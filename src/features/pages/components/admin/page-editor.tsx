// client: the page editors (PGS-033..PGS-036, PGS-051): form state, browser validation, the rich text editor, the
// version-checked save, the Save Bar / Mobile Action Bar and the leave guard
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import {
  AdminFloatingBar,
  adminFetch,
  useOnline,
  useUnsavedChanges,
  validationSummary,
} from "@/features/admin-shell/client";
import { PHOTO_UPLOAD_RULE, uploadImage } from "@/features/content-editor/client";
import { MobileActionBar } from "@/shared/ui/admin/mobile-action-bar";
import { AdminSaveBar, type AdminSaveBarState } from "@/shared/ui/admin/save-bar";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";
import { StatusBadge } from "@/shared/ui/status-badge";
import { toast } from "@/shared/ui/toast";
import {
  countDirtyPageFields,
  pageFormOf,
  pageLabel,
  pageSaveBody,
  validatePageForm,
  type PageForm,
} from "../../lib/admin";
import { NOT_FOUND_DEFAULTS, type AdminPage } from "../../schemas/pages";
import { SaveAlertRow, failureText, useSaveAlert } from "./inline-alert";
import { NotFoundContentCard } from "./not-found-editor";
import {
  ContentCard,
  OnThisPageCard,
  SearchSharingCard,
  ShowOnSiteCard,
  type FieldErrors,
} from "./page-editor-cards";

export type PageEditorProps = {
  page: AdminPage;
  storage: { configured: boolean; mediaBaseUrl: string | null };
  /** The 404 preview's "Contact me" (PGS-064): shown only while the contact link hook answers. */
  contactHref?: string | null;
};

const SAVE = { label: "Save changes", busyLabel: "Saving…" } as const;
/** The `history.state` key of the editor's browser-Back guard entry (PGS-035). */
export const BACK_GUARD = "__pagesBackGuard";
const FIELD_ORDER = ["title", "intro", "body", "visible", "metaTitle", "metaDescription"];

/**
 * A page editor (PGS-033, PGS-036; undrawn, OD-209: the Edit project look `163:6719`). Header: Back ("Pages"), the
 * page name, its status badge and "View page"; a 720 column (Content, and for About "On this page") and a 360 column
 * (Show on site with the last-updated line, Search & sharing); the floating Save Bar (`87:837`) from `lg`, the Mobile
 * Action Bar below it (PGS-051). The Not found page has one Content card and its preview. Save publishes (OD-210).
 */
export function PageEditor({ page, storage, contactHref = null }: PageEditorProps) {
  const router = useRouter();
  const online = useOnline();
  const register = useUnsavedChanges((s) => s.register);
  const unregister = useUnsavedChanges((s) => s.unregister);
  const discardVersion = useUnsavedChanges((s) => s.discardVersion);
  const key = page.key;
  const isNotFound = key === "not_found";
  const formId = `pages:${key}`;

  const [current, setCurrent] = useState<AdminPage>(page);
  const [baseline, setBaseline] = useState<PageForm>(() => pageFormOf(page));
  const [value, setValue] = useState<PageForm>(baseline);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [summary, setSummary] = useState(false);
  const [saving, setSaving] = useState(false);
  const { alert, clear, show, actionRef } = useSaveAlert();
  const rootRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);

  const dirtyCount = useMemo(() => countDirtyPageFields(value, baseline), [value, baseline]);
  const isDirty = dirtyCount > 0;
  // "Show on site" without the text it needs is an inline error as soon as it shows (PGS-033, PGS-006).
  const visibleError = isNotFound ? undefined : validatePageForm(key, value).visible;
  const shownErrors: FieldErrors = {
    ...errors,
    ...(visibleError ? { visible: visibleError } : {}),
  };
  if (!visibleError) delete shownErrors.visible;

  useEffect(() => {
    register(formId, { dirtyCount, noun: "page" });
  }, [dirtyCount, formId, register]);
  useEffect(() => () => unregister(formId), [formId, unregister]);
  const seenDiscard = useRef(discardVersion);
  useEffect(() => {
    if (discardVersion !== seenDiscard.current) {
      seenDiscard.current = discardVersion;
      setValue(baseline);
      setErrors({});
      setSummary(false);
    }
  }, [discardVersion, baseline]);

  // The browser Back asks first (PGS-035): while the form is dirty one guard entry of this page (marked in
  // `history.state`) sits on top, so Back lands on this page again and opens the leave dialog; "Keep editing" puts the
  // guard back, "Discard changes" goes back for real. A guard entry is pushed only when none is current, so edit, save,
  // edit again keeps one guard. (After a save the guard stays: one more Back press stays on the editor.)
  useEffect(() => {
    if (!isDirty) return;
    const pushGuard = () =>
      window.history.pushState(
        { ...(window.history.state ?? {}), [BACK_GUARD]: true },
        "",
        window.location.href,
      );
    if (!window.history.state?.[BACK_GUARD]) pushGuard();
    let leaving = false;
    const onPop = () => {
      if (leaving || window.history.state?.[BACK_GUARD]) return;
      void useUnsavedChanges
        .getState()
        .confirmLeave()
        .then((leave) => {
          if (leave) {
            leaving = true;
            window.history.back();
          } else {
            pushGuard();
          }
        });
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [isDirty]);

  const update = useCallback((patch: Partial<PageForm>) => {
    setValue((prev) => ({ ...prev, ...patch }));
  }, []);

  /** Inline validation on blur (PGS-034): the field's own error from the shared schema. */
  const validate = useCallback(
    (field: string) => {
      const found = validatePageForm(key, value)[field];
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        if (found && field !== "visible") next[field] = found;
        return next;
      });
    },
    [key, value],
  );

  const focusFirstError = useCallback(() => {
    requestAnimationFrame(() => {
      const invalid = [
        ...(rootRef.current?.querySelectorAll<HTMLElement>("[aria-invalid='true']") ?? []),
      ].find((el) => (typeof el.checkVisibility === "function" ? el.checkVisibility() : true));
      invalid?.focus();
      invalid?.scrollIntoView?.({ block: "center" });
    });
  }, []);

  const save = async () => {
    if (saving || !online) return;
    const found = validatePageForm(key, value);
    if (Object.keys(found).length > 0) {
      setErrors(found);
      setSummary(true);
      focusFirstError();
      return;
    }
    clear();
    setSaving(true);
    const sent = value;
    const res = await adminFetch<{ page: AdminPage }>(`/api/admin/pages/${key}`, {
      method: "PUT",
      json: pageSaveBody(key, sent, current.version),
    });
    setSaving(false);
    if (!res.ok) {
      if (res.kind === "unauthorized") return;
      if (res.kind === "validation") {
        setErrors(res.fieldErrors);
        setSummary(true);
        focusFirstError();
      } else if (res.kind === "version_conflict") show({ kind: "conflict" });
      else show({ kind: "failed", text: failureText(res, "this page") });
      return;
    }
    const saved = pageFormOf(res.data.page);
    setCurrent(res.data.page);
    setBaseline(saved);
    // Typing during the save stays on top of what was saved.
    setValue((prev) => {
      const next = { ...saved };
      for (const field of Object.keys(prev) as (keyof PageForm)[]) {
        if (JSON.stringify(prev[field]) !== JSON.stringify(sent[field])) {
          (next as Record<string, unknown>)[field] = prev[field];
        }
      }
      return next;
    });
    setErrors({});
    setSummary(false);
    toast({ type: "success", title: "Page saved" });
  };

  /** 409 Reload (PGS-034): the latest page, after the leave dialog when there are unsaved edits. */
  const reload = async () => {
    if (isDirty && !(await useUnsavedChanges.getState().confirmLeave())) return;
    const res = await adminFetch<{ page: AdminPage }>(`/api/admin/pages/${key}`);
    if (!res.ok) {
      if (res.kind !== "unauthorized")
        show({ kind: "failed", text: "Couldn't load this page. Try again." });
      return;
    }
    const fresh = pageFormOf(res.data.page);
    setCurrent(res.data.page);
    setBaseline(fresh);
    setValue(fresh);
    setErrors({});
    setSummary(false);
    clear();
  };

  const discard = () => {
    setValue(baseline);
    setErrors({});
    setSummary(false);
  };

  const onBack = async (event: MouseEvent<HTMLAnchorElement>) => {
    if (!isDirty) return;
    event.preventDefault();
    if (await useUnsavedChanges.getState().confirmLeave()) router.push("/admin/pages");
  };

  const uploadsOn = storage.configured && online;
  const uploadBodyImage = useCallback(async (file: File) => {
    const result = await uploadImage(file, {
      rule: PHOTO_UPLOAD_RULE,
      processUrl: "/api/admin/pages/media/process",
      kind: "photo",
    });
    if (!result.ok) throw new Error(result.message);
    return { key: result.image.key, width: result.image.width, height: result.image.height };
  }, []);

  // The keyboard never covers the focused field (PGS-051): below `lg` a focused field that ends under the docked
  // Mobile Action Bar (or under the visual viewport's bottom while a keyboard is open) is scrolled to the centre.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const reveal = () => {
      const el = document.activeElement;
      if (!(el instanceof HTMLElement) || !root.contains(el) || window.innerWidth >= 1024) return;
      const viewport = window.visualViewport;
      const bottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
      const barTop = barRef.current?.getBoundingClientRect().top ?? bottom;
      const limit = Math.min(bottom, barTop);
      const box = el.getBoundingClientRect();
      if (box.bottom > limit || box.top < 0) el.scrollIntoView({ block: "center" });
    };
    const onFocus = () => requestAnimationFrame(reveal);
    root.addEventListener("focusin", onFocus);
    window.visualViewport?.addEventListener("resize", onFocus);
    window.addEventListener("resize", onFocus);
    return () => {
      root.removeEventListener("focusin", onFocus);
      window.visualViewport?.removeEventListener("resize", onFocus);
      window.removeEventListener("resize", onFocus);
    };
  }, []);

  const label = pageLabel(key);
  const barState: AdminSaveBarState = saving ? "saving" : isDirty ? "dirty" : "saved";
  const errorList = FIELD_ORDER.filter((f) => errors[f]).map((f) => errors[f]!);

  return (
    <div
      ref={rootRef}
      data-slot="pages-editor"
      data-key={key}
      className="relative flex flex-col gap-space-4 pb-[150px] lg:gap-space-6 lg:pb-24"
    >
      <div data-slot="pages-edit-header" className="flex flex-col gap-space-3">
        <Link
          href="/admin/pages"
          onClick={onBack}
          className="hidden w-fit items-center gap-space-1 rounded-xs text-label-small text-muted-foreground outline-none hover:text-foreground focus-visible:ring-focus lg:inline-flex"
        >
          <Icon name="arrow-left-01" size={16} />
          Pages
        </Link>
        <div className="flex items-center gap-space-4">
          <div className="flex min-w-px flex-1 flex-col gap-space-1-5">
            <h1 className="sr-only lg:not-sr-only lg:truncate lg:text-heading-admin-page lg:text-foreground">
              {label}
            </h1>
            {isNotFound ? (
              <p className="text-caption leading-4 text-muted-foreground">Shown for broken links</p>
            ) : (
              <div className="flex items-center gap-space-2-5">
                <StatusBadge status={current.status} />
              </div>
            )}
          </div>
          {isNotFound ? null : current.public && current.path ? (
            <Button asChild variant="outline" className="shrink-0">
              <a href={current.path} target="_blank" rel="noopener noreferrer">
                View page
                <Icon name="arrow-up-right-01" size={16} />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </Button>
          ) : (
            <Button
              variant="outline"
              disabled
              trailingIcon="arrow-up-right-01"
              className="shrink-0"
            >
              View page
            </Button>
          )}
        </div>
      </div>

      {summary && errorList.length > 0 ? (
        <div
          role="alert"
          data-slot="pages-error-summary"
          className="flex flex-col gap-space-1 rounded-lg border border-destructive-border bg-destructive-subtle px-space-4 py-space-3 text-body-small text-destructive-strong"
        >
          <span className="flex items-center gap-space-2-5">
            <Icon name="alert-circle" size={18} />
            {validationSummary(errors)}
          </span>
          <ul className="list-disc pl-space-8">
            {errorList.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {alert ? (
        <SaveAlertRow
          alert={alert}
          actionRef={actionRef}
          slot="pages-editor"
          conflictText="This page changed in another tab. Reload to see the latest."
          onReload={() => void reload()}
          onRetry={() => void save()}
        />
      ) : null}

      {isNotFound ? (
        <NotFoundContentCard
          value={value}
          update={update}
          errors={shownErrors}
          validate={validate}
          defaults={NOT_FOUND_DEFAULTS}
          contactHref={contactHref}
        />
      ) : (
        <div className="grid items-start gap-space-4 lg:gap-space-6 xl:grid-cols-[minmax(0,720px)_360px]">
          <div className="flex min-w-0 flex-col gap-space-4 lg:gap-space-5">
            <ContentCard
              value={value}
              update={update}
              errors={shownErrors}
              validate={validate}
              mediaBaseUrl={storage.mediaBaseUrl}
              onUploadImage={uploadsOn ? uploadBodyImage : undefined}
            />
            {key === "about" ? <OnThisPageCard value={value} update={update} /> : null}
          </div>
          <div className="flex min-w-0 flex-col gap-space-4 lg:gap-space-5">
            <ShowOnSiteCard
              pageKey={key}
              value={value}
              update={update}
              error={shownErrors.visible}
              contentUpdatedAt={current.contentUpdatedAt}
            />
            <SearchSharingCard
              value={value}
              update={update}
              errors={shownErrors}
              validate={validate}
            />
          </div>
        </div>
      )}

      <AdminFloatingBar data-testid="pages-save-bar">
        <AdminSaveBar
          state={barState}
          dirtyCount={dirtyCount}
          disabled={!online}
          single={SAVE}
          onDiscard={isDirty ? discard : undefined}
          onPublish={() => void save()}
        />
      </AdminFloatingBar>
      <div
        ref={barRef}
        data-testid="pages-mobile-action-bar"
        className="fixed inset-x-0 bottom-0 z-30 lg:hidden"
      >
        <MobileActionBar
          state={barState}
          dirtyCount={dirtyCount}
          disabled={!online || !isDirty}
          single={SAVE}
          onDiscard={isDirty ? discard : undefined}
          onPublish={() => void save()}
        />
      </div>
    </div>
  );
}
