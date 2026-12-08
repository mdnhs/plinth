// client: the side-sheet editor of one testimonial: form state, validation, photo upload, save and delete (TST-033..TST-038)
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
  TESTIMONIAL_FORM_FIELDS,
  TESTIMONIAL_PHOTO_RULE,
  countDirtyFields,
  emptyTestimonialForm,
  formFromTestimonial,
  validateTestimonialForm,
  testimonialLabel,
  type TestimonialForm as TestimonialFormValue,
} from "../../lib/admin";
import type { AdminTestimonial } from "../../schemas/testimonials";
import type { AvatarTint } from "@/shared/ui/avatar";
import { TestimonialForm } from "./testimonial-form";

type Failure = Extract<AdminFetchResult<unknown>, { ok: false }>;

/**
 * Below lg the delete confirm is a bottom sheet (TST-051, OD-232; undrawn, the shared Bottom Sheet `116:809` look, as
 * the Tech stack group dialogs): full width at the bottom, radius 3xl on the top corners, Shadow/top, no stroke, 34
 * below for the home indicator, the 36x5 `border-strong` grabber 8 from the top, the content 23 from the top.
 */
const DELETE_SHEET_BELOW_LG =
  "max-lg:top-auto max-lg:bottom-0 max-lg:left-0 max-lg:w-full max-lg:max-w-none max-lg:translate-x-0 max-lg:translate-y-0 max-lg:rounded-t-3xl max-lg:rounded-b-none max-lg:border-0 max-lg:pt-[23px] max-lg:pb-[34px] max-lg:shadow-top";

/** The confirm's buttons below lg: 44 high, sharing the width (the Mobile Action Bar's one-tap size). */
const DELETE_SHEET_BUTTON = "max-lg:h-11 max-lg:flex-1";

/** The "This testimonial no longer exists" toast of TST-033 (a removed or unknown testimonial). */
export function goneToast() {
  toast({ type: "error", title: "This testimonial no longer exists" });
}

export type TestimonialSheetProps = {
  /** The entry being edited, or null for a new one (`?edit=new`). */
  entry: AdminTestimonial | null;
  storageConfigured: boolean;
  storagePublicBaseUrl: string | null;
  /** A save or create succeeded: the list takes the entry (and, for a create, the new order version). */
  onSaved: (entry: AdminTestimonial, created: { orderVersion: number } | null) => void;
  /** The entry was deleted: the list drops it and takes the new order version. */
  onDeleted: (id: string, orderVersion: number) => void;
  /** Fresh data for this entry (409 Reload) replaces it in the list. */
  onEntryReloaded: (entry: AdminTestimonial) => void;
  /** The list must be read again (409 on delete). */
  onReloadList: () => Promise<void>;
  /**
   * The testimonial is gone (404 on Reload, save or delete): the list toasts "This testimonial no longer exists"
   * once, closes the sheet and reads the list again (closing first, so the `?edit=` of a removed id never reaches
   * the list's own unknown-id toast).
   */
  onGone: () => void;
  /** Closes the sheet (after the leave check). */
  onClose: () => void;
  /** Upload dependencies (tests). */
  uploadDeps?: UploadDeps;
  /** The initials fill of this testimonial's avatar (its display index, TST-009). */
  tint?: AvatarTint;
};

/**
 * The sheet's inline alert (TST-036, TST-037): a 409 (Reload) or another failure (Retry when it can be tried again).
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
    : "Couldn't delete the testimonial. Check your connection and try again.";
}

/** Field paths of a 400 from `PUT` carry the `testimonial.` prefix of its body (`{ testimonial, version }`). */
function fieldErrors(errors: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [path, message] of Object.entries(errors)) {
    const key = path.replace(/^testimonial\./, "").split(".")[0]!;
    if (!out[key]) out[key] = message;
  }
  return out;
}

/**
 * The testimonial sheet (undrawn, OD-231: the Education `97:3186` frame) in the shared `SideSheetEditor`: "Edit
 * testimonial" / "Add testimonial" with "Changes publish when you click Save."; footer Delete (an existing one),
 * Cancel and Save changes ("Add testimonial" for a new one). Save validates in the browser first (inline errors, focus on the
 * first invalid field); the offline banner disables Save and Delete; a 409 keeps the sheet open with Reload.
 */
export function TestimonialSheet({
  entry,
  storageConfigured,
  storagePublicBaseUrl,
  onSaved,
  onDeleted,
  onEntryReloaded,
  onReloadList,
  onGone,
  onClose,
  uploadDeps,
  tint = "brand",
}: TestimonialSheetProps) {
  const online = useOnline();
  const isNew = entry === null;
  // The sheet is keyed by the entry it opened for, so the first values are read once.
  const [initial] = useState(() => (entry ? formFromTestimonial(entry) : emptyTestimonialForm()));
  const [value, setValue] = useState<TestimonialFormValue>(initial);
  const [baseline, setBaseline] = useState<TestimonialFormValue>(initial);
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
  const [photo, setPhoto] = useState<{
    uploading: boolean;
    error: string | null;
    fileName: string | null;
  }>({ uploading: false, error: null, fileName: null });
  const bodyRef = useRef<HTMLDivElement>(null);
  // Guards against a second submit before React re-renders with `saving` (a double click).
  const busy = useRef(false);

  const dirtyCount = countDirtyFields(value, baseline);
  const uploadsDisabled = storageMissing || !online;

  const update = useCallback((patch: Partial<TestimonialFormValue>) => {
    setValue((prev) => ({ ...prev, ...patch }));
  }, []);

  const onBlurField = (field: keyof TestimonialFormValue) => {
    const result = validateTestimonialForm(value);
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
    for (const field of TESTIMONIAL_FORM_FIELDS) if (next[field]) ordered[field] = next[field];
    setErrors(Object.keys(ordered).length > 0 ? ordered : next);
    focusFirstError();
  };

  /** 409 Reload (TST-036): the latest testimonial; unsaved edits are lost after the leave confirm. */
  const reloadEntry = async () => {
    if (!entry) return;
    if (
      countDirtyFields(value, baseline) > 0 &&
      !(await useUnsavedChanges.getState().confirmLeave())
    )
      return;
    const res = await adminFetch<AdminTestimonial>(`/api/admin/testimonials/${entry.id}`);
    if (!res.ok) {
      if (res.kind === "error" && res.status === 404) {
        onGone();
        return;
      }
      showApiErrorToast(res, { subject: "This testimonial" });
      return;
    }
    const fresh = formFromTestimonial(res.data);
    setValue(fresh);
    setBaseline(fresh);
    setBaseVersion(res.data.version);
    setAlert(null);
    setErrors({});
    setPhoto({ uploading: false, error: null, fileName: null });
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
      onGone();
      return;
    }
    if (res.kind === "version_conflict") {
      showAlert({ kind: "conflict" });
      // The list takes the current entry, so a sheet reopened later starts from it; this form keeps its values
      // and its version until Reload.
      if (entry) {
        const latest = await adminFetch<AdminTestimonial>(`/api/admin/testimonials/${entry.id}`);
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
    if (!online || busy.current || photo.uploading) return;
    const checked = validateTestimonialForm(value);
    if (!checked.ok) {
      showErrors(checked.errors);
      return;
    }
    busy.current = true;
    setSaving(true);
    try {
      if (!entry) {
        const res = await adminFetch<{ testimonial: AdminTestimonial; orderVersion: number }>(
          "/api/admin/testimonials",
          { method: "POST", json: checked.input },
        );
        if (!res.ok) return void (await handleFailure(res, () => void save(), "save"));
        toast({ type: "success", title: "Testimonial saved" });
        onSaved(res.data.testimonial, { orderVersion: res.data.orderVersion });
        return;
      }
      const res = await adminFetch<{ testimonial: AdminTestimonial }>(
        `/api/admin/testimonials/${entry.id}`,
        {
          method: "PUT",
          json: { testimonial: checked.input, version: baseVersion },
        },
      );
      if (!res.ok) return void (await handleFailure(res, () => void save(), "save"));
      toast({ type: "success", title: "Testimonial saved" });
      onSaved(res.data.testimonial, null);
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
        `/api/admin/testimonials/${entry.id}`,
        { method: "DELETE", json: { version: baseVersion } },
      );
      setConfirmDelete(false);
      if (res.ok) {
        toast({ type: "success", title: "Testimonial deleted" });
        onDeleted(entry.id, res.data.orderVersion);
        return;
      }
      if (res.kind === "version_conflict") {
        // TST-037: the conflict alert, and the list (with this testimonial's new version) is read again.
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

  const pickPhoto = async (file: File) => {
    if (uploadsDisabled) return;
    setPhoto({ uploading: true, error: null, fileName: null });
    const result = await uploadImage(
      file,
      {
        rule: TESTIMONIAL_PHOTO_RULE,
        processUrl: "/api/admin/testimonials/media/process",
        kind: "avatar",
      },
      undefined,
      uploadDeps,
    );
    if (result.ok) {
      setPhoto({ uploading: false, error: null, fileName: file.name });
      update({ avatarKey: result.image.key });
      return;
    }
    if (result.kind === "storage_not_configured") setStorageMissing(true);
    setPhoto({ uploading: false, error: result.message, fileName: null });
  };

  const photoUrl =
    value.avatarKey && entry && value.avatarKey === entry.avatarKey
      ? (entry.avatar?.url2x ?? null)
      : mediaUrl(storagePublicBaseUrl, value.avatarKey);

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
      title={isNew ? "Add testimonial" : "Edit testimonial"}
      description="Changes publish when you click Save."
      dirtyCount={dirtyCount}
      noun="testimonial"
      formId="testimonial"
      slot="testimonial-sheet"
      onRequestClose={onClose}
      footer={
        <>
          {entry ? (
            <Button
              variant="ghost"
              leadingIcon="delete-02"
              disabled={!online || pending}
              data-slot="testimonial-sheet-delete"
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
            disabled={!online || pending || photo.uploading}
            data-slot="testimonial-sheet-save"
            className={isNew ? undefined : "w-[117px]"}
            onClick={() => void save()}
          >
            {isNew ? "Add testimonial" : "Save changes"}
          </Button>
        </>
      }
      mobileFooter={
        // The Mobile Action Bar (TST-051, OD-172): the dirty count, the Delete link and one Save (Save publishes).
        <MobileActionBar
          state={pending ? "saving" : dirtyCount > 0 ? "dirty" : isNew ? "idle" : "saved"}
          dirtyCount={dirtyCount}
          disabled={!online || photo.uploading}
          single={{ label: isNew ? "Add testimonial" : "Save changes", busyLabel: "Saving…" }}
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
            data-slot={alert.kind === "conflict" ? "testimonial-conflict" : "testimonial-failure"}
            className="flex items-center gap-space-3 rounded-lg border border-destructive-border bg-destructive-subtle px-space-3-5 py-space-2-5 text-caption leading-4 text-destructive-strong"
          >
            <Icon name="alert-circle" size={16} className="shrink-0" />
            <span className="min-w-px flex-1">
              {alert.kind === "conflict"
                ? "This testimonial changed in another tab. Reload to see the latest."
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
            data-testid="testimonial-delete-dialog"
            className={DELETE_SHEET_BELOW_LG}
            // The confirm has no Radix trigger, so Radix would return focus to nothing: after a delete 409 the
            // alert's Reload keeps it; after Cancel it goes back to the Delete control that opened the confirm.
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              if (alertActionRef.current?.isConnected) alertActionRef.current.focus();
              else if (deleteOpener.current?.isConnected) deleteOpener.current.focus();
              else focusFirstField();
            }}
          >
            <div
              aria-hidden="true"
              data-slot="testimonial-delete-dialog-grabber"
              className="absolute top-space-2 left-1/2 h-[5px] w-9 -translate-x-1/2 rounded-[3px] bg-border-strong lg:hidden"
            />
            <DialogHeader icon="delete-02">
              <DialogTitle>Delete this testimonial?</DialogTitle>
              <DialogDescription>
                The quote from {entry ? testimonialLabel(entry) : ""} is removed from the site and
                the admin. This can&apos;t be undone.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                variant="outline"
                className={DELETE_SHEET_BUTTON}
                onClick={() => setConfirmDelete(false)}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                className={DELETE_SHEET_BUTTON}
                disabled={deleting}
                onClick={() => void remove()}
              >
                Delete
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <TestimonialForm
          value={value}
          onChange={update}
          onBlurField={onBlurField}
          errors={errors}
          photo={{
            photoUrl,
            tint,
            fileName: photo.fileName,
            uploading: photo.uploading,
            error: photo.error,
            disabled: uploadsDisabled,
            storageMissing,
            onPick: (file) => void pickPhoto(file),
            onRemove: () => {
              setPhoto({ uploading: false, error: null, fileName: null });
              update({ avatarKey: null });
            },
          }}
        />
      </div>
    </SideSheetEditor>
  );
}
