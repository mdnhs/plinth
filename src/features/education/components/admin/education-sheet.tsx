// client: the side-sheet editor of one entry: form state, validation, logo upload, save and delete (EDU-033..EDU-038)
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  OfflineBanner,
  adminFetch,
  showApiErrorToast,
  useOnline,
  useUnsavedChanges,
  type AdminFetchResult,
} from "@/features/admin-shell/client";
import {
  SideSheetEditor,
  mediaUrl,
  uploadImage,
  useSideSheetClose,
  type UploadDeps,
} from "@/features/content-editor/client";
import { MobileActionBar } from "@/shared/ui/admin/mobile-action-bar";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { toast } from "@/shared/ui/toast";
import {
  EDUCATION_FORM_FIELDS,
  EDUCATION_LOGO_RULE,
  countDirtyFields,
  emptyEducationForm,
  formFromEntry,
  validateEducationForm,
  type EducationForm as EducationFormValue,
} from "../../lib/admin";
import type { AdminEducation } from "../../schemas/education";
import { EducationForm } from "./education-form";

type Failure = Extract<AdminFetchResult<unknown>, { ok: false }>;

/** The "This entry no longer exists" toast of EDU-033 (a removed or unknown entry). */
export function goneToast() {
  toast({ type: "error", title: "This entry no longer exists" });
}

export type EducationSheetProps = {
  /** The entry being edited, or null for a new one (`?edit=new`). */
  entry: AdminEducation | null;
  storageConfigured: boolean;
  storagePublicBaseUrl: string | null;
  /** A save or create succeeded: the list takes the entry (and, for a create, the new order version). */
  onSaved: (entry: AdminEducation, created: { orderVersion: number } | null) => void;
  /** The entry was deleted: the list drops it and takes the new order version. */
  onDeleted: (id: string, orderVersion: number) => void;
  /** Fresh data for this entry (409 Reload) replaces it in the list. */
  onEntryReloaded: (entry: AdminEducation) => void;
  /** The entry is gone (404) or the list must be read again (409 on delete). */
  onReloadList: () => Promise<void>;
  /** Closes the sheet (after the leave check). */
  onClose: () => void;
  /** Upload dependencies (tests). */
  uploadDeps?: UploadDeps;
};

/**
 * The sheet's inline alert (EDU-036, EDU-037): a 409 (Reload) or another failure (Retry when it can be tried again).
 * Toasts sit under the modal sheet (OD-47 (a)), so nothing the sheet needs is only in a toast. `tick` gives every
 * failure a new alert element, so a repeated one is announced and focused again.
 */
type SheetAlert =
  | { kind: "conflict"; tick: number }
  | { kind: "failed"; tick: number; text: string; retry: (() => void) | null };

function failureText(res: Failure, action: "save" | "delete"): string {
  if (res.kind === "rate_limited") {
    const minutes = Math.max(1, Math.ceil(res.retryAfterSeconds / 60));
    return minutes === 1
      ? "Too many attempts. Try again in 1 minute."
      : `Too many attempts. Try again in ${minutes} minutes.`;
  }
  return action === "save"
    ? "Couldn't save changes. Check your connection and try again."
    : "Couldn't delete the entry. Check your connection and try again.";
}

/** Field paths of a 400 from `PUT` carry the `education.` prefix of its body (`{ education, version }`). */
function fieldErrors(errors: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [path, message] of Object.entries(errors)) {
    const key = path.replace(/^education\./, "").split(".")[0]!;
    if (!out[key]) out[key] = message;
  }
  return out;
}

/**
 * `Sheet / Edit education` (97:3186) for one entry, in the shared `SideSheetEditor` frame: "Edit education" /
 * "Add education" (OD-165) with "Changes publish when you click Save."; footer Delete (an existing entry), Cancel and
 * Save changes ("Add education" for a new one). Save validates in the browser first (inline errors, focus on the
 * first invalid field); the offline banner disables Save and Delete; a 409 keeps the sheet open with Reload.
 */
export function EducationSheet({
  entry,
  storageConfigured,
  storagePublicBaseUrl,
  onSaved,
  onDeleted,
  onEntryReloaded,
  onReloadList,
  onClose,
  uploadDeps,
}: EducationSheetProps) {
  const online = useOnline();
  const isNew = entry === null;
  // The sheet is keyed by the entry it opened for, so the first values are read once.
  const [initial] = useState(() => (entry ? formFromEntry(entry) : emptyEducationForm()));
  const [value, setValue] = useState<EducationFormValue>(initial);
  const [baseline, setBaseline] = useState<EducationFormValue>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // The version the form's values were read at: set on open and by an explicit Reload only, and sent with every save
  // and delete, so a list refresh underneath (after a 409) can never turn a stale form into an overwrite.
  const [baseVersion, setBaseVersion] = useState(entry?.version ?? 0);
  // A 409 or a failed request: the inline alert (reachable by keyboard inside the modal); its action takes focus.
  const [alert, setAlert] = useState<SheetAlert | null>(null);
  const alertActionRef = useRef<HTMLButtonElement>(null);
  const showAlert = useCallback(
    (next: { kind: "conflict" } | { kind: "failed"; text: string; retry: (() => void) | null }) =>
      setAlert((prev) => ({ ...next, tick: (prev?.tick ?? 0) + 1 }) as SheetAlert),
    [],
  );
  useEffect(() => {
    if (alert) alertActionRef.current?.focus();
  }, [alert]);
  const [storageMissing, setStorageMissing] = useState(!storageConfigured);
  const [logo, setLogo] = useState<{
    uploading: boolean;
    error: string | null;
    fileName: string | null;
  }>({ uploading: false, error: null, fileName: null });
  const bodyRef = useRef<HTMLDivElement>(null);
  // Guards against a second submit before React re-renders with `saving` (a double click).
  const busy = useRef(false);

  const dirtyCount = countDirtyFields(value, baseline);
  const uploadsDisabled = storageMissing || !online;

  const update = useCallback((patch: Partial<EducationFormValue>) => {
    setValue((prev) => ({ ...prev, ...patch }));
  }, []);

  const onBlurField = (field: keyof EducationFormValue) => {
    const result = validateEducationForm(value);
    setErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      if (!result.ok && result.errors[field]) next[field] = result.errors[field]!;
      return next;
    });
  };

  /** The first field of the body (the Type control), as the sheet's own first focus. */
  const focusFirstField = () => {
    requestAnimationFrame(() => {
      bodyRef.current
        ?.querySelector<HTMLElement>(
          ':is(input:not([type=file]), select, textarea, button):not(:disabled):not([tabindex="-1"])',
        )
        ?.focus();
    });
  };

  const focusFirstError = () => {
    requestAnimationFrame(() => {
      const invalid = bodyRef.current?.querySelector<HTMLElement>("[aria-invalid='true']");
      invalid?.focus();
    });
  };

  const showErrors = (next: Record<string, string>) => {
    const ordered: Record<string, string> = {};
    for (const field of EDUCATION_FORM_FIELDS) if (next[field]) ordered[field] = next[field];
    setErrors(Object.keys(ordered).length > 0 ? ordered : next);
    focusFirstError();
  };

  /** 409 Reload (EDU-036): the latest entry; unsaved edits are lost after the leave confirm. */
  const reloadEntry = async () => {
    if (!entry) return;
    if (
      countDirtyFields(value, baseline) > 0 &&
      !(await useUnsavedChanges.getState().confirmLeave())
    )
      return;
    const res = await adminFetch<AdminEducation>(`/api/admin/education/${entry.id}`);
    if (!res.ok) {
      if (res.kind === "error" && res.status === 404) {
        goneToast();
        await onReloadList();
        onClose();
        return;
      }
      showApiErrorToast(res, { subject: "This entry" });
      return;
    }
    const fresh = formFromEntry(res.data);
    setValue(fresh);
    setBaseline(fresh);
    setBaseVersion(res.data.version);
    setAlert(null);
    setErrors({});
    setLogo({ uploading: false, error: null, fileName: null });
    onEntryReloaded(res.data);
    // Reload unmounts with the alert while it holds focus: focus goes to the first field, not to the page body.
    focusFirstField();
  };

  const handleFailure = async (res: Failure, retry: () => void, action: "save" | "delete") => {
    if (res.kind === "validation") {
      showErrors(fieldErrors(res.fieldErrors));
      return;
    }
    if (res.kind === "error" && res.status === 404) {
      goneToast();
      await onReloadList();
      onClose();
      return;
    }
    if (res.kind === "version_conflict") {
      showAlert({ kind: "conflict" });
      // The list takes the current entry, so a sheet reopened later starts from it; this form keeps its values
      // and its version until Reload.
      if (entry) {
        const latest = await adminFetch<AdminEducation>(`/api/admin/education/${entry.id}`);
        if (latest.ok) onEntryReloaded(latest.data);
      }
      return;
    }
    if (res.kind === "unauthorized") return;
    showAlert({
      kind: "failed",
      text: failureText(res, action),
      retry: res.kind === "rate_limited" ? null : retry,
    });
  };

  const save = async () => {
    if (!online || busy.current || logo.uploading) return;
    const checked = validateEducationForm(value);
    if (!checked.ok) {
      showErrors(checked.errors);
      return;
    }
    busy.current = true;
    setSaving(true);
    try {
      if (!entry) {
        const res = await adminFetch<{ entry: AdminEducation; orderVersion: number }>(
          "/api/admin/education",
          { method: "POST", json: checked.input },
        );
        if (!res.ok) return void (await handleFailure(res, () => void save(), "save"));
        toast({ type: "success", title: "Education saved" });
        onSaved(res.data.entry, { orderVersion: res.data.orderVersion });
        return;
      }
      const res = await adminFetch<{ entry: AdminEducation }>(`/api/admin/education/${entry.id}`, {
        method: "PUT",
        json: { education: checked.input, version: baseVersion },
      });
      if (!res.ok) return void (await handleFailure(res, () => void save(), "save"));
      toast({ type: "success", title: "Education saved" });
      onSaved(res.data.entry, null);
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!entry || !online || busy.current) return;
    busy.current = true;
    setDeleting(true);
    try {
      const res = await adminFetch<{ ok: true; orderVersion: number }>(
        `/api/admin/education/${entry.id}`,
        { method: "DELETE", json: { version: baseVersion } },
      );
      setConfirmDelete(false);
      if (res.ok) {
        toast({ type: "success", title: "Entry deleted" });
        onDeleted(entry.id, res.data.orderVersion);
        return;
      }
      if (res.kind === "version_conflict") {
        // EDU-037: the conflict alert, and the list (with this entry's new version) is read again.
        showAlert({ kind: "conflict" });
        await onReloadList();
        return;
      }
      await handleFailure(res, () => void remove(), "delete");
    } finally {
      busy.current = false;
      setDeleting(false);
    }
  };

  const pickLogo = async (file: File) => {
    if (uploadsDisabled) return;
    setLogo({ uploading: true, error: null, fileName: null });
    const result = await uploadImage(
      file,
      {
        rule: EDUCATION_LOGO_RULE,
        processUrl: "/api/admin/education/media/process",
        kind: "logo",
      },
      undefined,
      uploadDeps,
    );
    if (result.ok) {
      setLogo({ uploading: false, error: null, fileName: file.name });
      update({ logoKey: result.image.key });
      return;
    }
    if (result.kind === "storage_not_configured") setStorageMissing(true);
    setLogo({ uploading: false, error: result.message, fileName: null });
  };

  const logoUrl =
    value.logoKey && entry && value.logoKey === entry.logoKey
      ? (entry.logo?.url2x ?? null)
      : mediaUrl(storagePublicBaseUrl, value.logoKey);

  const requestClose = useSideSheetClose(dirtyCount, onClose);
  // The Delete control (desktop button or mobile link) that opened the confirm, for the focus after Cancel.
  const deleteOpener = useRef<HTMLElement | null>(null);
  // The clicked control itself: Safari (iOS and macOS) does not focus a tapped or clicked button, so the active
  // element is then `body`, which must not be taken as the opener (focus would be lost after Cancel).
  const openConfirm = (event?: { currentTarget?: EventTarget | null }) => {
    const target = event?.currentTarget ?? document.activeElement;
    deleteOpener.current =
      target instanceof HTMLElement &&
      target !== document.body &&
      target !== document.documentElement
        ? target
        : null;
    setConfirmDelete(true);
  };
  const pending = saving || deleting;

  return (
    <SideSheetEditor
      open
      title={isNew ? "Add education" : "Edit education"}
      description="Changes publish when you click Save."
      dirtyCount={dirtyCount}
      noun="entry"
      formId="education"
      slot="education-sheet"
      onRequestClose={onClose}
      footer={
        <>
          {entry ? (
            <Button
              variant="ghost"
              leadingIcon="delete-02"
              disabled={!online || pending}
              data-slot="education-sheet-delete"
              // Width pinned to Figma (97): Chrome sets the Manrope label about 1px narrower.
              className="w-[97px] text-destructive!"
              onClick={openConfirm}
            >
              Delete
            </Button>
          ) : null}
          <span aria-hidden="true" className="min-w-px flex-1" />
          {/* Widths pinned to Figma (77 / 117): Chrome sets the Manrope labels about 1px narrower. */}
          <Button variant="outline" className="w-[77px]" onClick={() => void requestClose()}>
            Cancel
          </Button>
          <Button
            disabled={!online || pending || logo.uploading}
            data-slot="education-sheet-save"
            className={isNew ? undefined : "w-[117px]"}
            onClick={() => void save()}
          >
            {isNew ? "Add education" : "Save changes"}
          </Button>
        </>
      }
      mobileFooter={
        // The Mobile Action Bar (EDU-051, OD-172): the dirty count, the Delete link and one Save (Save publishes).
        <MobileActionBar
          state={pending ? "saving" : dirtyCount > 0 ? "dirty" : isNew ? "idle" : "saved"}
          dirtyCount={dirtyCount}
          disabled={!online || logo.uploading}
          single={{ label: isNew ? "Add education" : "Save changes", busyLabel: "Saving…" }}
          statusAction={
            entry ? { label: "Delete", destructive: true, onClick: openConfirm } : undefined
          }
          onPublish={() => void save()}
        />
      }
    >
      <div ref={bodyRef} className="contents">
        {alert ? (
          <div
            key={alert.tick}
            role="alert"
            data-slot={alert.kind === "conflict" ? "education-conflict" : "education-failure"}
            className="flex items-center gap-space-3 rounded-lg border border-destructive-border bg-destructive-subtle px-space-3-5 py-space-2-5 text-caption leading-4 text-destructive-strong"
          >
            <Icon name="alert-circle" size={16} className="shrink-0" />
            <span className="min-w-px flex-1">
              {alert.kind === "conflict"
                ? "This entry changed in another tab. Reload to see the latest."
                : alert.text}
            </span>
            {alert.kind === "conflict" ? (
              <Button ref={alertActionRef} variant="outline" onClick={() => void reloadEntry()}>
                Reload
              </Button>
            ) : alert.retry ? (
              <Button
                ref={alertActionRef}
                variant="outline"
                onClick={() => {
                  // Retry unmounts with the alert while it holds focus: focus goes to the first field (not the
                  // dialog container) while the request runs again; a new failure focuses the new alert's action.
                  setAlert(null);
                  focusFirstField();
                  alert.retry?.();
                }}
              >
                Retry
              </Button>
            ) : null}
          </div>
        ) : null}
        <OfflineBanner />
        <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
          <DialogContent
            // The confirm has no Radix trigger, so Radix would return focus to nothing: after a delete 409 the
            // alert's Reload keeps it; after Cancel it goes back to the Delete control that opened the confirm.
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              if (alertActionRef.current?.isConnected) alertActionRef.current.focus();
              else if (deleteOpener.current?.isConnected) deleteOpener.current.focus();
              else focusFirstField();
            }}
          >
            <DialogHeader icon="delete-02">
              <DialogTitle>Delete this entry?</DialogTitle>
              <DialogDescription>
                It is removed from the site and the admin. This can&apos;t be undone.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setConfirmDelete(false)}>
                Cancel
              </Button>
              <Button variant="destructive" disabled={deleting} onClick={() => void remove()}>
                Delete
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <EducationForm
          value={value}
          onChange={update}
          onBlurField={onBlurField}
          errors={errors}
          logo={{
            logoUrl,
            fileName: logo.fileName,
            uploading: logo.uploading,
            error: logo.error,
            disabled: uploadsDisabled,
            storageMissing,
            onPick: (file) => void pickLogo(file),
            onRemove: () => {
              setLogo({ uploading: false, error: null, fileName: null });
              update({ logoKey: null });
            },
          }}
        />
      </div>
    </SideSheetEditor>
  );
}
