// client: the Add / Rename group dialog and the Delete group confirm: form state, requests and inline alerts (TEC-036)
"use client";

import { useRef, useState, type ReactNode } from "react";
import { adminFetch, useOnline } from "@/features/admin-shell/client";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";
import { NAME_TAKEN_MESSAGE, groupDeleteDescription, validateGroupName } from "../../lib/admin";
import type { AdminGroup } from "../../schemas/tech-stack";
import { InlineAlert, failureText, useInlineAlert } from "./inline-alert";

/**
 * Below lg the group dialogs are bottom sheets (TEC-053, OD-183; undrawn, the shared Bottom Sheet `116:809` look):
 * full width at the bottom, radius 3xl on the top corners, Shadow/top, no stroke, 34 below for the home indicator,
 * the 36x5 `border-strong` grabber 8 from the top (drawn only), the content 23 from the top.
 */
const SHEET_BELOW_LG =
  "max-lg:top-auto max-lg:bottom-0 max-lg:left-0 max-lg:w-full max-lg:max-w-none max-lg:translate-x-0 max-lg:translate-y-0 max-lg:rounded-t-3xl max-lg:rounded-b-none max-lg:border-0 max-lg:pt-[23px] max-lg:pb-[34px] max-lg:shadow-top";

/** The footer buttons of the sheet form: 44 high, sharing the width (the Mobile Action Bar's one-tap size). */
const SHEET_BUTTON = "max-lg:h-11 max-lg:flex-1";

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
        className={SHEET_BELOW_LG}
        {...(describedBy === undefined ? {} : { "aria-describedby": undefined })}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          onClosed();
        }}
      >
        <div
          aria-hidden="true"
          data-slot="tech-group-dialog-grabber"
          className="absolute top-space-2 left-1/2 h-[5px] w-9 -translate-x-1/2 rounded-[3px] bg-border-strong lg:hidden"
        />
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
  const { alert, setAlert, show, actionRef } = useInlineAlert();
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
      show({
        kind: "failed",
        text: failureText(res, "Couldn't save the group. Check your connection and try again."),
        retry: res.kind === "rate_limited" ? null : () => void submit(),
      });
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
            slot="tech-group"
            conflictText="This group changed in another tab. Reload to see the latest."
            onReload={() => void reload()}
            onRetry={() => {
              if (alert.kind === "failed") alert.retry?.();
            }}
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
          <Button
            variant="outline"
            type="button"
            className={SHEET_BUTTON}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="submit" className={SHEET_BUTTON} disabled={busy || !online}>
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
  const { alert, setAlert, show, actionRef } = useInlineAlert();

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
        text: failureText(res, "Couldn't delete the group. Check your connection and try again."),
        retry: res.kind === "rate_limited" ? null : () => void remove(),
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
          slot="tech-group"
          conflictText="This group changed in another tab. Reload to see the latest."
          onReload={() => void reload()}
          onRetry={() => {
            if (alert.kind === "failed") alert.retry?.();
          }}
        />
      ) : null}
      <DialogFooter>
        <Button variant="outline" className={SHEET_BUTTON} onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button
          variant="destructive"
          className={SHEET_BUTTON}
          disabled={busy || !online}
          onClick={() => void remove()}
        >
          Delete
        </Button>
      </DialogFooter>
    </GroupDialogFrame>
  );
}
