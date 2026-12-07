// client: the Add / Rename group dialog and the Delete group confirm: form state, requests and inline alerts (TEC-036)
"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { adminFetch, useOnline, type AdminFetchResult } from "@/features/admin-shell/client";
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
import { Input } from "@/shared/ui/input";
import { NAME_TAKEN_MESSAGE, groupDeleteDescription, validateGroupName } from "../../lib/admin";
import type { AdminGroup } from "../../schemas/tech-stack";

type Failure = Extract<AdminFetchResult<unknown>, { ok: false }>;

/** An inline alert of a dialog (OD-47 (a): nothing the dialog needs is only in a toast under it). */
type DialogAlert =
  | { kind: "conflict"; tick: number }
  | { kind: "failed"; tick: number; text: string; retry: boolean };

function failureText(res: Failure, action: "save" | "delete"): string {
  if (res.kind === "rate_limited") {
    const minutes = Math.max(1, Math.ceil(res.retryAfterSeconds / 60));
    return `Too many attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`;
  }
  return action === "save"
    ? "Couldn't save the group. Check your connection and try again."
    : "Couldn't delete the group. Check your connection and try again.";
}

function useDialogAlert() {
  const [alert, setAlert] = useState<DialogAlert | null>(null);
  const actionRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (alert) actionRef.current?.focus();
  }, [alert]);
  const show = (next: { kind: "conflict" } | { kind: "failed"; text: string; retry: boolean }) =>
    setAlert((prev) => ({ ...next, tick: (prev?.tick ?? 0) + 1 }) as DialogAlert);
  return { alert, setAlert, show, actionRef };
}

function InlineAlert({
  alert,
  actionRef,
  conflictText,
  onReload,
  onRetry,
}: {
  alert: DialogAlert;
  actionRef: React.RefObject<HTMLButtonElement | null>;
  conflictText: string;
  onReload: () => void;
  onRetry: () => void;
}) {
  return (
    <div
      key={alert.tick}
      role="alert"
      data-slot={alert.kind === "conflict" ? "tech-group-conflict" : "tech-group-failure"}
      className="flex items-center gap-space-3 rounded-lg border border-destructive-border bg-destructive-subtle px-space-3-5 py-space-2-5 text-caption leading-4 text-destructive-strong"
    >
      <Icon name="alert-circle" size={16} className="shrink-0" />
      <span className="min-w-px flex-1">
        {alert.kind === "conflict" ? conflictText : alert.text}
      </span>
      {alert.kind === "conflict" ? (
        <Button ref={actionRef} variant="outline" onClick={onReload}>
          Reload
        </Button>
      ) : alert.retry ? (
        <Button ref={actionRef} variant="outline" onClick={onRetry}>
          Retry
        </Button>
      ) : null}
    </div>
  );
}

/** The shared frame: the dialog without a Radix trigger returns focus through `onClosed` (TEC-036). */
function GroupDialogFrame({
  open,
  onOpenChange,
  onClosed,
  slot,
  describedBy,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onClosed: () => void;
  slot: string;
  /** No description (the Add / Rename dialog): Radix is told so, the field's helper describes the input. */
  describedBy?: undefined | null;
  children: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid={slot}
        {...(describedBy === undefined ? {} : { "aria-describedby": undefined })}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          onClosed();
        }}
      >
        {children}
      </DialogContent>
    </Dialog>
  );
}

export type GroupDialogProps = {
  /** `add` (no group) or `rename` (the group). */
  group: AdminGroup | null;
  open: boolean;
  /** The group version the rename sends (the page keeps the highest one seen). */
  version: () => number;
  onAdded: (group: AdminGroup, groupsVersion: number) => void;
  onRenamed: (group: AdminGroup) => void;
  /** 409 Reload or 404: the page reads the stack again; resolves with the fresh group (null when it is gone). */
  onReload: () => Promise<AdminGroup | null>;
  onGone: () => void;
  onOpenChange: (open: boolean) => void;
  /** The dialog closed: focus goes back to its opener (or the added group). */
  onClosed: () => void;
};

/**
 * Add group / Rename group (TEC-036, OD-180; undrawn, the shared `Dialog` look of the delete confirms without the
 * icon): Name ("Group name", helper "Shown above its logos on the site.") and Cancel / Add group (Save). Inline
 * validation and `name_taken` ("A group with this name already exists."); a 409 shows the conflict alert with Reload.
 */
export function GroupDialog({
  group,
  open,
  version,
  onAdded,
  onRenamed,
  onReload,
  onGone,
  onOpenChange,
  onClosed,
}: GroupDialogProps) {
  const online = useOnline();
  const rename = group !== null;
  const [name, setName] = useState(group?.name ?? "");
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const { alert, setAlert, show, actionRef } = useDialogAlert();
  const inputRef = useRef<HTMLInputElement>(null);

  const submit = async () => {
    if (busy || !online) return;
    const checked = validateGroupName(name);
    if (!checked.ok) {
      setError(checked.error);
      inputRef.current?.focus();
      return;
    }
    setBusy(true);
    setAlert(null);
    try {
      const res = rename
        ? await adminFetch<{ group: AdminGroup }>(`/api/admin/tech-stack/groups/${group.id}`, {
            method: "PUT",
            json: { group: { name: checked.name }, version: version() },
          })
        : await adminFetch<{ group: AdminGroup; groupsVersion: number }>(
            "/api/admin/tech-stack/groups",
            { method: "POST", json: { name: checked.name } },
          );
      if (res.ok) {
        if (rename) onRenamed(res.data.group);
        else {
          const data = res.data as { group: AdminGroup; groupsVersion: number };
          onAdded(data.group, data.groupsVersion);
        }
        return;
      }
      if (res.kind === "validation") {
        setError(res.fieldErrors.name ?? Object.values(res.fieldErrors)[0]);
        inputRef.current?.focus();
        return;
      }
      if (res.kind === "error" && res.code === "name_taken") {
        setError(NAME_TAKEN_MESSAGE);
        inputRef.current?.focus();
        return;
      }
      if (res.kind === "error" && res.status === 404) return onGone();
      if (res.kind === "version_conflict") return show({ kind: "conflict" });
      if (res.kind === "unauthorized") return;
      show({ kind: "failed", text: failureText(res, "save"), retry: res.kind !== "rate_limited" });
    } finally {
      setBusy(false);
    }
  };

  const reload = async () => {
    const fresh = await onReload();
    if (!fresh) return onGone();
    setAlert(null);
    setName(fresh.name);
    setError(undefined);
    inputRef.current?.focus();
  };

  return (
    <GroupDialogFrame
      open={open}
      onOpenChange={onOpenChange}
      onClosed={onClosed}
      slot="tech-group-dialog"
      describedBy={null}
    >
      <form
        noValidate
        className="contents"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <DialogHeader>
          <DialogTitle>{rename ? "Rename group" : "Add group"}</DialogTitle>
        </DialogHeader>
        {alert ? (
          <InlineAlert
            alert={alert}
            actionRef={actionRef}
            conflictText="This group changed in another tab. Reload to see the latest."
            onReload={() => void reload()}
            onRetry={() => void submit()}
          />
        ) : null}
        <Input
          ref={inputRef}
          label="Group name"
          name="name"
          autoComplete="off"
          helper="Shown above its logos on the site."
          value={name}
          error={error}
          onChange={(event) => setName(event.target.value)}
          onBlur={() => {
            if (!name) return;
            const checked = validateGroupName(name);
            setError(checked.ok ? undefined : checked.error);
          }}
        />
        <DialogFooter>
          <Button variant="outline" type="button" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy || !online}>
            {rename ? "Save" : "Add group"}
          </Button>
        </DialogFooter>
      </form>
    </GroupDialogFrame>
  );
}

export type DeleteGroupDialogProps = {
  group: AdminGroup;
  open: boolean;
  version: () => number;
  onDeleted: (id: string, groupsVersion: number) => void;
  onReload: () => Promise<AdminGroup | null>;
  onGone: () => void;
  onOpenChange: (open: boolean) => void;
  onClosed: () => void;
};

/**
 * Delete group (TEC-036): "Delete <Group>?" / "Its N technologies are removed from the site and the admin. This
 * can't be undone." ("This group is empty."), Cancel / Delete; a 409 shows the conflict alert with Reload.
 */
export function DeleteGroupDialog({
  group,
  open,
  version,
  onDeleted,
  onReload,
  onGone,
  onOpenChange,
  onClosed,
}: DeleteGroupDialogProps) {
  const online = useOnline();
  const [busy, setBusy] = useState(false);
  const { alert, setAlert, show, actionRef } = useDialogAlert();

  const remove = async () => {
    if (busy || !online) return;
    setBusy(true);
    setAlert(null);
    try {
      const res = await adminFetch<{ ok: true; version: number }>(
        `/api/admin/tech-stack/groups/${group.id}`,
        { method: "DELETE", json: { version: version() } },
      );
      if (res.ok) return onDeleted(group.id, res.data.version);
      if (res.kind === "error" && res.status === 404) return onGone();
      if (res.kind === "version_conflict") return show({ kind: "conflict" });
      if (res.kind === "unauthorized") return;
      show({
        kind: "failed",
        text: failureText(res, "delete"),
        retry: res.kind !== "rate_limited",
      });
    } finally {
      setBusy(false);
    }
  };

  const reload = async () => {
    const fresh = await onReload();
    if (!fresh) return onGone();
    setAlert(null);
  };

  return (
    <GroupDialogFrame
      open={open}
      onOpenChange={onOpenChange}
      onClosed={onClosed}
      slot="tech-group-delete-dialog"
    >
      <DialogHeader icon="delete-02">
        <DialogTitle>{`Delete ${group.name}?`}</DialogTitle>
        <DialogDescription>{groupDeleteDescription(group.technologies.length)}</DialogDescription>
      </DialogHeader>
      {alert ? (
        <InlineAlert
          alert={alert}
          actionRef={actionRef}
          conflictText="This group changed in another tab. Reload to see the latest."
          onReload={() => void reload()}
          onRetry={() => void remove()}
        />
      ) : null}
      <DialogFooter>
        <Button variant="outline" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button variant="destructive" disabled={busy || !online} onClick={() => void remove()}>
          Delete
        </Button>
      </DialogFooter>
    </GroupDialogFrame>
  );
}
