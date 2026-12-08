import { messageInputSchema } from "../schemas/messages";

/** The public POST body cap (OD-246): the route refuses a larger body with 413, the form before posting. */
export const CONTACT_MAX_BODY_BYTES = 8 * 1024;

/** The copy for a message refused by its size in bytes (it can be under 2,000 characters in a multi-byte script). */
export const MESSAGE_TOO_LARGE = "This message is too large to send. Please shorten it.";

/** The UTF-8 size of a JSON body. */
export function jsonBytes(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).length;
}

// The public Let's Talk form (MSG-072..MSG-074): pure helpers shared by the form island and its tests.

export type FormValues = { name: string; email: string; body: string };
export type FormStep = 1 | 2 | 3;

/** The three steps as drawn (`36:246`, `37:246`, `37:233`). */
export const FORM_STEPS = [
  {
    field: "name",
    question: "What's your name?",
    placeholder: "Your name or team",
    nextLabel: "Next: Where can I reach you?",
  },
  {
    field: "email",
    question: "Where can I reach you?",
    placeholder: "you@email.com",
    nextLabel: "Next: What would you like to talk about?",
  },
  {
    field: "body",
    question: "What would you like to talk about?",
    placeholder: "A project, a role, or just say hi…",
    nextLabel: "Send message",
  },
] as const satisfies readonly {
  field: keyof FormValues;
  question: string;
  placeholder: string;
  nextLabel: string;
}[];

/**
 * The server refuses a token younger than this (`CONTACT_TOKEN_MIN_AGE_MS` in the server-only `contact-crypto`, kept
 * equal by the unit test), plus a 100 ms margin for clock steps between the two.
 */
const TOKEN_MIN_AGE_MS = 3_000 + 100;

/** How long to wait before posting with a token fetched at `fetchedAt` (0 once it is old enough; MSG-073). */
export function tokenWaitMs(fetchedAt: number, now: number): number {
  return Math.max(0, TOKEN_MIN_AGE_MS - (now - fetchedAt));
}

/** A fetched timing token older than this is fetched again before sending (MSG-073). */
export const TOKEN_MAX_AGE_MS = 90 * 60 * 1000;

/** The step's error with the shared schema (MSG-004), or null when the value passes. */
export function stepError(step: FormStep, values: FormValues): string | null {
  const field = FORM_STEPS[step - 1]!.field;
  const result = messageInputSchema.shape[field].safeParse(values[field]);
  return result.success ? null : (result.error.issues[0]?.message ?? "Please check this field.");
}

export const validStep = (step: FormStep, values: FormValues) => stepError(step, values) === null;

/** The success title's name (MSG-073): the first word of the name as typed. */
export function firstWord(name: string): string {
  return name.trim().split(/\s+/u)[0] ?? "";
}

/** Whole minutes of a `Retry-After` header (at least 1). */
export function retryMinutes(header: string | null): number {
  const seconds = Number(header);
  return Number.isFinite(seconds) && seconds > 0 ? Math.max(1, Math.ceil(seconds / 60)) : 1;
}

export type FormFailure =
  | { kind: "rate_limited"; minutes: number }
  | { kind: "site_busy"; minutes: number }
  | { kind: "form_closed" }
  | { kind: "failed" };

const minutesText = (n: number) => (n === 1 ? "1 minute" : `${n} minutes`);

/** The refusal copy shown on step 3 with the values kept (MSG-073). */
export function failureText(failure: FormFailure, options: { email?: boolean } = {}): string {
  switch (failure.kind) {
    case "rate_limited":
      return `Too many messages from this connection. Please try again in ${minutesText(failure.minutes)}.`;
    case "site_busy":
      return `Lots of messages are arriving right now. Please try again in ${minutesText(failure.minutes)}.`;
    case "form_closed":
      return "The form is closed right now.";
    case "failed":
      // With an email the line goes on: "…, or email <address>." (MSG-073).
      return options.email
        ? "Couldn't send your message. Please try again"
        : "Couldn't send your message. Please try again.";
  }
}
