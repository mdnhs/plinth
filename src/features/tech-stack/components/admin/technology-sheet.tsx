// client: the side-sheet editor of one technology: form state, validation, logo upload, save and delete (TEC-038..TEC-044)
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Icon } from "@/shared/ui/icon/icon";
import { toast } from "@/shared/ui/toast";
import {
  TECHNOLOGY_FORM_FIELDS,
  TECH_STACK_LOGO_RULE,
  countDirtyFields,
  emptyTechnologyForm,
  formFromTechnology,
  validateTechnologyForm,
  type TechnologyForm as TechnologyFormValue,
} from "../../lib/admin";
import type { AdminTechnology } from "../../schemas/tech-stack";
import { TechnologyForm } from "./technology-form";

type Failure = Extract<AdminFetchResult<unknown>, { ok: false }>;

/** The "This technology no longer exists" toast of TEC-038 (a removed or unknown technology). */
export function goneToast() {
  toast({ type: "error", title: "This technology no longer exists" });
}

export type TechnologySheetProps = {
  /** The technology being edited, or null for a new one (`?edit=new`). */
  technology: AdminTechnology | null;
  /** The group a new technology starts in (`?group=`, else the first group). */
  defaultGroupId: string;
  groups: readonly { id: string; name: string }[];
  storageConfigured: boolean;
  storagePublicBaseUrl: string | null;
  /** Opened from the banner's Upload logos: focus starts on the logo row's Upload button (TEC-044). */
  focusUpload?: boolean;
  /** A save or create succeeded: the page takes the technology and the group versions the answer carried. */
  onSaved: (
    technology: AdminTechnology,
    groupVersions: Record<string, number>,
    created: boolean,
  ) => void;
  /** The technology was deleted: the page drops it and takes its group's new version. */
  onDeleted: (id: string, groupId: string, groupVersion: number) => void;
  /** Fresh data for this technology (409 Reload) replaces it on the page. */
  onTechnologyReloaded: (technology: AdminTechnology) => void;
  /** The technology is gone (404) or the page must be read again (409 on delete). */
  onReloadAll: () => Promise<void>;
  onClose: () => void;
  /** Upload dependencies (tests). */
  uploadDeps?: UploadDeps;
};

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
    : "Couldn't delete the technology. Check your connection and try again.";
}

/** Field paths of a 400 from `PUT` carry the `technology.` prefix of its body (`{ technology, version }`). */
function fieldErrors(errors: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [path, message] of Object.entries(errors)) {
    const key = path.replace(/^technology\./, "").split(".")[0]!;
    if (!out[key]) out[key] = message;
  }
  return out;
}

/**
 * The technology editor (TEC-039, OD-179; undrawn, the Education sheet `97:3186` frame through `SideSheetEditor`):
 * "Edit technology" / "Add technology" with "Changes publish when you click Save."; footer Delete (an existing
 * technology), Cancel and Save changes ("Add technology" for a new one). Save validates in the browser first; the
 * offline banner disables Save and Delete; a 409 keeps the sheet open with Reload (OD-47 (a)).
 */
export function TechnologySheet({
  technology,
  defaultGroupId,
  groups,
  storageConfigured,
  storagePublicBaseUrl,
  focusUpload,
  onSaved,
  onDeleted,
  onTechnologyReloaded,
  onReloadAll,
  onClose,
  uploadDeps,
}: TechnologySheetProps) {
  const online = useOnline();
  const isNew = technology === null;
  const [initial] = useState(() =>
    technology ? formFromTechnology(technology) : emptyTechnologyForm(defaultGroupId),
  );
  const [value, setValue] = useState<TechnologyFormValue>(initial);
  const [baseline, setBaseline] = useState<TechnologyFormValue>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // The version the form was read at: sent with every save and delete (TEC-041), changed only by Reload.
  const [baseVersion, setBaseVersion] = useState(technology?.version ?? 0);
  const [loaded, setLoaded] = useState(technology);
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
  const busy = useRef(false);

  // TEC-044: the banner's Upload logos lands on the logo row's Upload button (after the sheet's own first focus).
  useEffect(() => {
    if (!focusUpload) return;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        bodyRef.current
          ?.querySelector<HTMLButtonElement>('[data-testid="tech-logo-row-pick"]:not(:disabled)')
          ?.focus();
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [focusUpload]);

  const dirtyCount = countDirtyFields(value, baseline);
  const uploadsDisabled = storageMissing || !online;

  const update = useCallback((patch: Partial<TechnologyFormValue>) => {
    setValue((prev) => ({ ...prev, ...patch }));
  }, []);

  const onBlurField = (field: keyof TechnologyFormValue) => {
    const result = validateTechnologyForm(value);
    setErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      if (!result.ok && result.errors[field]) next[field] = result.errors[field]!;
      return next;
    });
  };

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
      bodyRef.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
    });
  };

  const showErrors = (next: Record<string, string>) => {
    const ordered: Record<string, string> = {};
    for (const field of TECHNOLOGY_FORM_FIELDS) if (next[field]) ordered[field] = next[field];
    setErrors(Object.keys(ordered).length > 0 ? ordered : next);
    focusFirstError();
  };

  const gone = async () => {
    goneToast();
    await onReloadAll();
    onClose();
  };

  /** 409 Reload (TEC-041): the latest technology; unsaved edits are lost only after the leave confirm. */
  const reloadTechnology = async () => {
    if (!technology) return;
    if (
      countDirtyFields(value, baseline) > 0 &&
      !(await useUnsavedChanges.getState().confirmLeave())
    )
      return;
    const res = await adminFetch<AdminTechnology>(
      `/api/admin/tech-stack/technologies/${technology.id}`,
    );
    if (!res.ok) {
      if (res.kind === "error" && res.status === 404) return void (await gone());
      showApiErrorToast(res, { subject: "This technology" });
      return;
    }
    const fresh = formFromTechnology(res.data);
    setValue(fresh);
    setBaseline(fresh);
    setBaseVersion(res.data.version);
    setLoaded(res.data);
    setAlert(null);
    setErrors({});
    setLogo({ uploading: false, error: null, fileName: null });
    onTechnologyReloaded(res.data);
    focusFirstField();
  };

  const handleFailure = async (res: Failure, retry: () => void, action: "save" | "delete") => {
    if (res.kind === "validation") return showErrors(fieldErrors(res.fieldErrors));
    if (res.kind === "error" && res.status === 404) {
      // A create into a group deleted meanwhile answers 404 too: the page is read again.
      if (isNew) {
        await onReloadAll();
        return showErrors({ groupId: "This group no longer exists. Choose another group." });
      }
      return void (await gone());
    }
    if (res.kind === "version_conflict") {
      showAlert({ kind: "conflict" });
      if (technology) {
        const latest = await adminFetch<AdminTechnology>(
          `/api/admin/tech-stack/technologies/${technology.id}`,
        );
        if (latest.ok) onTechnologyReloaded(latest.data);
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
    const checked = validateTechnologyForm(value);
    if (!checked.ok) return showErrors(checked.errors);
    busy.current = true;
    setSaving(true);
    try {
      if (!technology) {
        const res = await adminFetch<{ technology: AdminTechnology; groupVersion: number }>(
          "/api/admin/tech-stack/technologies",
          { method: "POST", json: checked.input },
        );
        if (!res.ok) return void (await handleFailure(res, () => void save(), "save"));
        toast({ type: "success", title: "Technology saved" });
        onSaved(
          res.data.technology,
          { [res.data.technology.groupId]: res.data.groupVersion },
          true,
        );
        return;
      }
      const res = await adminFetch<{
        technology: AdminTechnology;
        groupVersions: Record<string, number>;
      }>(`/api/admin/tech-stack/technologies/${technology.id}`, {
        method: "PUT",
        json: { technology: checked.input, version: baseVersion },
      });
      if (!res.ok) return void (await handleFailure(res, () => void save(), "save"));
      toast({ type: "success", title: "Technology saved" });
      onSaved(res.data.technology, res.data.groupVersions, false);
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!technology || !online || busy.current) return;
    busy.current = true;
    setDeleting(true);
    try {
      const res = await adminFetch<{ ok: true; groupId: string; version: number }>(
        `/api/admin/tech-stack/technologies/${technology.id}`,
        { method: "DELETE", json: { version: baseVersion } },
      );
      setConfirmDelete(false);
      if (res.ok) {
        toast({ type: "success", title: "Technology deleted" });
        onDeleted(technology.id, res.data.groupId, res.data.version);
        return;
      }
      if (res.kind === "version_conflict") {
        showAlert({ kind: "conflict" });
        await onReloadAll();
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
        rule: TECH_STACK_LOGO_RULE,
        processUrl: "/api/admin/tech-stack/media/process",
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
    value.logoKey && loaded && value.logoKey === loaded.logoKey
      ? (loaded.logo?.url2x ?? null)
      : mediaUrl(storagePublicBaseUrl, value.logoKey);

  const requestClose = useSideSheetClose(dirtyCount, onClose);
  // The Delete control that opened the confirm (Safari does not focus a clicked button: `currentTarget`, not
  // `document.activeElement`, is the opener; TEC-042).
  const deleteOpener = useRef<HTMLElement | null>(null);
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
  const name = technology?.name ?? "";

  return (
    <SideSheetEditor
      open
      title={isNew ? "Add technology" : "Edit technology"}
      description="Changes publish when you click Save."
      dirtyCount={dirtyCount}
      noun="technology"
      formId="technology"
      slot="tech-sheet"
      onRequestClose={onClose}
      footer={
        <>
          {technology ? (
            <Button
              variant="ghost"
              leadingIcon="delete-02"
              disabled={!online || pending}
              data-slot="tech-sheet-delete"
              className="w-[97px] text-destructive!"
              onClick={openConfirm}
            >
              Delete
            </Button>
          ) : null}
          <span aria-hidden="true" className="min-w-px flex-1" />
          <Button variant="outline" className="w-[77px]" onClick={() => void requestClose()}>
            Cancel
          </Button>
          <Button
            disabled={!online || pending || logo.uploading}
            data-slot="tech-sheet-save"
            className={isNew ? undefined : "w-[117px]"}
            onClick={() => void save()}
          >
            {isNew ? "Add technology" : "Save changes"}
          </Button>
        </>
      }
      mobileFooter={
        <MobileActionBar
          state={pending ? "saving" : dirtyCount > 0 ? "dirty" : isNew ? "idle" : "saved"}
          dirtyCount={dirtyCount}
          disabled={!online || logo.uploading}
          single={{ label: isNew ? "Add technology" : "Save changes", busyLabel: "Saving…" }}
          statusAction={
            technology ? { label: "Delete", destructive: true, onClick: openConfirm } : undefined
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
            data-slot={alert.kind === "conflict" ? "tech-conflict" : "tech-failure"}
            className="flex items-center gap-space-3 rounded-lg border border-destructive-border bg-destructive-subtle px-space-3-5 py-space-2-5 text-caption leading-4 text-destructive-strong"
          >
            <Icon name="alert-circle" size={16} className="shrink-0" />
            <span className="min-w-px flex-1">
              {alert.kind === "conflict"
                ? "This technology changed in another tab. Reload to see the latest."
                : alert.text}
            </span>
            {alert.kind === "conflict" ? (
              <Button
                ref={alertActionRef}
                variant="outline"
                onClick={() => void reloadTechnology()}
              >
                Reload
              </Button>
            ) : alert.retry ? (
              <Button
                ref={alertActionRef}
                variant="outline"
                onClick={() => {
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
            data-testid="tech-delete-dialog"
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              if (alertActionRef.current?.isConnected) alertActionRef.current.focus();
              else if (deleteOpener.current?.isConnected) deleteOpener.current.focus();
              else focusFirstField();
            }}
          >
            <DialogHeader icon="delete-02">
              <DialogTitle>{`Delete ${name}?`}</DialogTitle>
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
        <TechnologyForm
          value={value}
          onChange={update}
          onBlurField={onBlurField}
          errors={errors}
          groups={groups}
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
