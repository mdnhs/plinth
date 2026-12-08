// client: the three-step form's state, the ?step URL state (nuqs), the timing token and the submission
"use client";

import { parseAsInteger, useQueryState } from "nuqs";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import type { MessageSource } from "@/server/db/schema";
import { Icon } from "@/shared/ui/icon/icon";
import {
  FORM_STEPS,
  TOKEN_MAX_AGE_MS,
  failureText,
  firstWord,
  retryMinutes,
  CONTACT_MAX_BODY_BYTES,
  MESSAGE_TOO_LARGE,
  jsonBytes,
  stepError,
  tokenWaitMs,
  type FormFailure,
  type FormStep,
  type FormValues,
} from "../../lib/form";
import { HONEYPOT_FIELD } from "../../schemas/messages";

export type LetsTalkFormProps = {
  source: MessageSource;
  /** The site's contact email, offered with the failure copy and the no-JavaScript line. */
  email: string | null;
  /** The server render (and the Suspense fallback): step 1, disabled until the island runs (MSG-075). */
  inert?: boolean;
};

const EMPTY: FormValues = { name: "", email: "", body: "" };
type Phase = "editing" | "sending" | "sent";
type Token = { value: string; at: number };

const stepParser = parseAsInteger.withOptions({ history: "push", shallow: true, scroll: false });

const noSubscribe = () => () => {};

const asStep = (value: number | null): FormStep => (value === 2 || value === 3 ? value : 1);

/**
 * "Drop a line" (MSG-072..MSG-075, MSG-095; Figma `36:246` and the states of `37:231`): a form named by its eyebrow,
 * the step counter "0N / 03", the question as the input's label (with a hidden "Step N of 3: "), the Mono/Input field
 * on a 1px `muted-foreground` rule (1.5px `destructive` in error), the 36px Next (40% while the value is invalid but
 * still focusable; on step 3 "Send message", widening to the spinner and "Sending…"), "← Back" on steps 2 and 3, the
 * error row, and the success card. `?step` is URL state (push on Next; a step whose earlier answers are missing is
 * replaced by step 1); no typed value goes into the URL or any storage (MSG-074). The timing token is fetched when
 * the form is first focused and again when it is older than 90 minutes; a `verification_failed` is retried once
 * with a fresh token.
 */
export function LetsTalkForm({ source, email }: Omit<LetsTalkFormProps, "inert">) {
  const [stepParam, setStepParam] = useQueryState("step", stepParser);
  return (
    <FormBody source={source} email={email} stepParam={stepParam} setStepParam={setStepParam} />
  );
}

const keepStep: SetStep = () => undefined;

/**
 * The prerendered form (the Suspense fallback of `LetsTalkForm`): step 1, disabled, without reading the URL, so the
 * static page needs no request data (MSG-075, MSG-076).
 */
export function LetsTalkFormFallback({ source, email }: Omit<LetsTalkFormProps, "inert">) {
  return <FormBody source={source} email={email} inert stepParam={null} setStepParam={keepStep} />;
}

type SetStep = (value: number | null, options?: { history?: "push" | "replace" }) => unknown;

function FormBody({
  source,
  email,
  inert = false,
  stepParam,
  setStepParam,
}: LetsTalkFormProps & { stepParam: number | null; setStepParam: SetStep }) {
  const id = useId();
  const [values, setValues] = useState<FormValues>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [failure, setFailure] = useState<FormFailure | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [phase, setPhase] = useState<Phase>("editing");
  const [announce, setAnnounce] = useState("");
  // False in the server render and during hydration: step 1 stays disabled until the island runs (MSG-075).
  const hydrated = useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
  const inFlight = useRef(false);
  const token = useRef<Token | null>(null);
  const fetchingToken = useRef<Promise<Token | null> | null>(null);
  const field = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const successHeading = useRef<HTMLHeadingElement>(null);
  const focusOnStep = useRef(false);
  const honeypot = useRef<HTMLInputElement>(null);

  // A loaded or shared URL with a step whose earlier answers are missing shows step 1 (and cleans the URL).
  const requested = asStep(stepParam);
  const reachable: FormStep =
    requested === 3 && stepError(1, values) === null && stepError(2, values) === null
      ? 3
      : requested >= 2 && stepError(1, values) === null
        ? 2
        : 1;
  const step: FormStep = inert ? 1 : reachable;
  useEffect(() => {
    if (inert || stepParam === null) return;
    if (reachable !== requested || (stepParam !== 2 && stepParam !== 3))
      void setStepParam(reachable === 1 ? null : reachable, { history: "replace" });
  }, [inert, stepParam, reachable, requested, setStepParam]);

  useEffect(() => {
    if (!focusOnStep.current) return;
    focusOnStep.current = false;
    field.current?.focus();
  }, [step]);
  useEffect(() => {
    if (phase === "sent") successHeading.current?.focus();
  }, [phase]);

  const config = FORM_STEPS[step - 1]!;
  const value = values[config.field];
  const invalid = stepError(step, values) !== null;
  const sending = phase === "sending";

  const fetchToken = async (): Promise<Token | null> => {
    if (token.current && Date.now() - token.current.at < TOKEN_MAX_AGE_MS) return token.current;
    fetchingToken.current ??= (async () => {
      try {
        const res = await fetch("/api/contact/token", { cache: "no-store" });
        if (!res.ok) return null;
        const data = (await res.json()) as { token?: unknown };
        if (typeof data.token !== "string") return null;
        token.current = { value: data.token, at: Date.now() };
        return token.current;
      } catch {
        return null;
      } finally {
        fetchingToken.current = null;
      }
    })();
    return fetchingToken.current;
  };

  const goTo = (next: FormStep) => {
    setError(null);
    setFailure(null);
    focusOnStep.current = true;
    setAnnounce(`Step ${next} of 3`);
    void setStepParam(next === 1 ? null : next, { history: "push" });
  };

  // Back is the browser's Back: a step above 1 is only ever reached by Next's push (a loaded URL without the earlier
  // answers falls back to step 1), so the previous entry is the previous step and browser Back then leaves one more.
  const goBack = () => {
    setError(null);
    setFailure(null);
    focusOnStep.current = true;
    setAnnounce(`Step ${step - 1} of 3`);
    window.history.back();
  };

  const payload = (current: Token | null) => ({
    ...values,
    source,
    token: current?.value,
    [HONEYPOT_FIELD]: honeypot.current?.value ?? "",
  });

  const post = async (current: Token | null): Promise<Response | null> => {
    // A token fetched moments ago (a quick visitor, a retry after a failure) is too young for the server: wait it out.
    const wait = current ? tokenWaitMs(current.at, Date.now()) : 0;
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    try {
      return await fetch("/api/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload(current)),
      });
    } catch {
      return null;
    }
  };

  const send = async () => {
    // A double click sends once: the ref answers before React re-renders.
    if (inFlight.current) return;
    inFlight.current = true;
    setPhase("sending");
    setFailure(null);
    const first = await fetchToken();
    // The real request body over the route's byte cap (multi-byte text can pass the 2,000-character rule) would
    // only answer 413: refuse it here, measured with the real token.
    if (jsonBytes(payload(first)) > CONTACT_MAX_BODY_BYTES) {
      inFlight.current = false;
      setPhase("editing");
      setError(MESSAGE_TOO_LARGE);
      setAttempt((n) => n + 1);
      return;
    }
    let res = await post(first);
    let body = res ? await readError(res) : null;
    if (res && res.status === 400 && body === "verification_failed") {
      // A token that aged out or was spent: one silent retry with a fresh one.
      token.current = null;
      res = await post(await fetchToken());
      body = res ? await readError(res) : null;
    }
    // A spent token is never reused, whatever the answer; the next one is fetched now so it has aged by the next try.
    token.current = null;
    inFlight.current = false;
    if (!res || res.status !== 201) void fetchToken();
    if (res && res.status === 201) {
      setPhase("sent");
      // The steps are done: the step leaves the URL without a history entry.
      void setStepParam(null, { history: "replace" });
      return;
    }
    setPhase("editing");
    setAttempt((n) => n + 1);
    // A refusal of the values themselves names the field's problem instead of inviting a retry.
    const issue = res?.status === 400 && body === "validation_failed" ? await readIssue(res) : null;
    if (res?.status === 413) setError(MESSAGE_TOO_LARGE);
    else if (issue) setError(issue);
    else if (res?.status === 429)
      setFailure({
        kind: body === "site_busy" ? "site_busy" : "rate_limited",
        minutes: retryMinutes(res.headers.get("retry-after")),
      });
    else if (res?.status === 409 && body === "form_closed") setFailure({ kind: "form_closed" });
    else setFailure({ kind: "failed" });
  };

  const next = (event?: FormEvent) => {
    event?.preventDefault();
    if (inert || sending) return;
    const problem = stepError(step, values);
    if (problem) {
      setError(problem);
      setAttempt((n) => n + 1);
      field.current?.focus();
      return;
    }
    if (step < 3) return goTo((step + 1) as FormStep);
    void send();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends, Shift+Enter adds a line (OD-242).
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      next();
    }
  };

  const reset = () => {
    setValues(EMPTY);
    setPhase("editing");
    setError(null);
    setFailure(null);
    focusOnStep.current = true;
    if (stepParam === null) requestAnimationFrame(() => field.current?.focus());
    void setStepParam(null, { history: "replace" });
  };

  const errorId = `${id}-error`;
  const eyebrowId = `${id}-eyebrow`;

  // The success title sits under the home section's h2, or directly under the Contact page's h1.
  const SuccessHeading = source === "page" ? "h2" : "h3";
  if (phase === "sent") {
    return (
      <div
        data-slot="lets-talk-success"
        className="flex w-full flex-col items-start gap-space-3 rounded-xl border border-border px-space-6 py-space-7"
      >
        <div className="flex items-center gap-space-2-5">
          <span
            aria-hidden="true"
            data-slot="lets-talk-success-check"
            className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent-500 text-white"
          >
            <Icon name="tick-02" size={16} />
          </span>
          <SuccessHeading
            ref={successHeading}
            tabIndex={-1}
            className="text-heading-h3 leading-6 text-foreground outline-none"
          >
            {`Thanks, ${firstWord(values.name)} — message sent.`}
          </SuccessHeading>
        </div>
        <p className="text-body-small text-foreground-secondary [overflow-wrap:anywhere]">
          {`I'll reply to ${values.email.trim()} within a couple of days.`}
        </p>
        <button
          type="button"
          data-slot="lets-talk-again"
          onClick={reset}
          className="relative cursor-pointer rounded-xs text-mono-small text-foreground outline-none after:absolute after:-inset-y-3 after:inset-x-0 focus-visible:ring-focus"
        >
          ↺ Send another message
        </button>
      </div>
    );
  }

  const disabledInput = inert || !hydrated;
  return (
    <form
      data-slot="lets-talk-form"
      aria-labelledby={eyebrowId}
      aria-busy={sending || undefined}
      noValidate
      onSubmit={next}
      onFocus={() => void fetchToken()}
      className="flex w-full flex-col gap-space-3-5"
    >
      <div className="flex w-full items-center justify-between">
        {/* An eyebrow, not a heading (the outline stays h1/h2 → content); it names the form. */}
        <p id={eyebrowId} className="text-mono-eyebrow text-muted-foreground uppercase">
          Drop a line
        </p>
        <p aria-hidden="true" className="text-mono-small-strong text-muted-foreground">
          <span className="text-foreground">{`0${step}`}</span>
          {" / 03"}
        </p>
      </div>
      <label htmlFor={`${id}-field`} className="text-heading-h3 text-foreground">
        <span className="sr-only">{`Step ${step} of 3: `}</span>
        {config.question}
      </label>
      <div
        data-slot="lets-talk-input"
        data-invalid={error ? "true" : undefined}
        className="flex w-full items-center justify-between gap-space-3 border-b border-muted-foreground pt-space-2-5 pb-space-3-5 has-[:focus-visible]:border-foreground data-[invalid=true]:border-transparent data-[invalid=true]:shadow-[inset_0_-1.5px_0_var(--destructive)]"
      >
        {step === 3 ? (
          <textarea
            ref={field}
            id={`${id}-field`}
            name="body"
            rows={1}
            value={values.body}
            placeholder={config.placeholder}
            readOnly={sending}
            disabled={disabledInput}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            onChange={(event) => {
              setValues((v) => ({ ...v, body: event.target.value }));
              if (error) setError(null);
              if (failure) setFailure(null);
            }}
            onKeyDown={onKeyDown}
            className="field-sizing-content max-h-[calc(8lh)] min-w-px flex-1 resize-none bg-transparent text-mono-input-mobile text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed md:text-mono-input"
          />
        ) : (
          <input
            ref={field}
            id={`${id}-field`}
            name={config.field}
            type={step === 2 ? "email" : "text"}
            inputMode={step === 2 ? "email" : undefined}
            autoComplete={step === 2 ? "email" : "name"}
            spellCheck={step === 2 ? false : undefined}
            value={value}
            placeholder={config.placeholder}
            readOnly={sending}
            disabled={disabledInput}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            onChange={(event) => {
              const nextValue = event.target.value;
              setValues((v) => ({ ...v, [config.field]: nextValue }));
              if (error) setError(null);
              if (failure) setFailure(null);
            }}
            className="min-w-px flex-1 bg-transparent text-mono-input-mobile text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed md:text-mono-input"
          />
        )}
        <button
          type="submit"
          data-slot="lets-talk-next"
          data-sending={sending ? "true" : undefined}
          aria-label={sending ? "Sending" : config.nextLabel}
          aria-disabled={invalid || sending || disabledInput ? true : undefined}
          disabled={disabledInput}
          className={`relative flex h-9 shrink-0 cursor-pointer items-center justify-center gap-space-1-5 rounded-md bg-primary text-primary-foreground outline-none after:absolute after:-inset-1 focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--brand)_30%,transparent)] focus-visible:focus-forced disabled:cursor-not-allowed ${
            sending ? "px-space-3 opacity-80" : "w-9"
          } ${!sending && (invalid || disabledInput) ? "opacity-40" : ""}`}
        >
          {sending ? (
            <>
              <Icon name="loading-03" size={16} className="motion-safe:animate-spin" />
              <span className="text-label-small leading-[18px]">Sending…</span>
            </>
          ) : (
            <Icon name="arrow-right-02" size={18} />
          )}
        </button>
      </div>
      {error || failure ? (
        <div
          key={attempt}
          id={errorId}
          role="alert"
          data-slot="lets-talk-error"
          className="flex items-start gap-space-1-5 text-label-small leading-[18px] text-destructive"
        >
          <Icon name="alert-circle" size={16} className="mt-px shrink-0" />
          <p>
            {error ?? failureText(failure!, { email: Boolean(email) })}
            {!error && failure?.kind === "failed" && email ? (
              <>
                {", or email "}
                <a href={`mailto:${email}`} className="underline underline-offset-2">
                  {email}
                </a>
                .
              </>
            ) : null}
          </p>
        </div>
      ) : null}
      {step > 1 ? (
        <button
          type="button"
          data-slot="lets-talk-back"
          disabled={sending}
          onClick={goBack}
          className="relative cursor-pointer self-start rounded-xs text-mono-small text-muted-foreground outline-none after:absolute after:-inset-y-3 after:inset-x-0 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-40"
        >
          ← Back
        </button>
      ) : null}
      {/* The honeypot (MSG-023): out of sight, out of the tab order and the accessibility tree. */}
      <input
        ref={honeypot}
        type="text"
        name={HONEYPOT_FIELD}
        tabIndex={-1}
        autoComplete="new-password"
        aria-hidden="true"
        defaultValue=""
        className="pointer-events-none absolute -left-[9999px] h-px w-px opacity-0"
      />
      <p role="status" className="sr-only">
        {announce}
      </p>
      {disabledInput ? (
        <noscript>
          <p className="text-body-small text-foreground-secondary">
            Turn on JavaScript to use the form
            {email ? (
              <>
                {", or email "}
                <a href={`mailto:${email}`} className="underline underline-offset-2">
                  {email}
                </a>
              </>
            ) : null}
            .
          </p>
        </noscript>
      ) : null}
    </form>
  );
}

/** The fields whose `validation_failed` issues carry the drawn copy (MSG-004). */
const ISSUE_FIELDS = new Set(["name", "email", "body"]);

/** The first field message of a `validation_failed` answer (the drawn copy, MSG-004), or null. */
async function readIssue(res: Response): Promise<string | null> {
  try {
    const data = (await res.clone().json()) as {
      error?: { issues?: { path?: unknown[]; message?: unknown }[] };
    };
    const issue = data.error?.issues?.find((i) => ISSUE_FIELDS.has(String(i.path?.[0])));
    return typeof issue?.message === "string" ? issue.message : null;
  } catch {
    return null;
  }
}

/** The error code of a refusal (the generic `{ error: { code } }` shape), or null. */
async function readError(res: Response): Promise<string | null> {
  if (res.ok) return null;
  try {
    // A clone, so the issues can still be read after the code.
    const data = (await res.clone().json()) as { error?: { code?: unknown } };
    return typeof data.error?.code === "string" ? data.error.code : null;
  } catch {
    return null;
  }
}
