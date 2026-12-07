// client: the inline alert of the sheet and the group dialogs focuses its action when it appears (TEC-036, TEC-041, TEC-042)
"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { AdminFetchResult } from "@/features/admin-shell/client";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";

type Failure = Extract<AdminFetchResult<unknown>, { ok: false }>;

/**
 * A modal's inline alert (OD-47 (a): toasts sit under the modal, so nothing it needs is only in a toast): a 409 with
 * Reload, or another failure with Retry when it can be tried again. `tick` gives every failure a new element, so a
 * repeated one is announced and focused again.
 */
export type InlineAlertState =
  | { kind: "conflict"; tick: number }
  | { kind: "failed"; tick: number; text: string; retry: (() => void) | null };

/** The failure line: the rate-limit wait, else `fallback` ("Couldn't save changes. …"). */
export function failureText(res: Failure, fallback: string): string {
  if (res.kind !== "rate_limited") return fallback;
  const minutes = Math.max(1, Math.ceil(res.retryAfterSeconds / 60));
  return minutes === 1
    ? "Too many attempts. Try again in 1 minute."
    : `Too many attempts. Try again in ${minutes} minutes.`;
}

/** The alert state; its action (Reload or Retry) takes focus each time an alert is shown. */
export function useInlineAlert() {
  const [alert, setAlert] = useState<InlineAlertState | null>(null);
  const actionRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (alert) actionRef.current?.focus();
  }, [alert]);
  const show = useCallback(
    (next: { kind: "conflict" } | { kind: "failed"; text: string; retry: (() => void) | null }) =>
      setAlert((prev) => ({ ...next, tick: (prev?.tick ?? 0) + 1 }) as InlineAlertState),
    [],
  );
  return { alert, setAlert, show, actionRef };
}

/** The alert row (`destructive-subtle`, 16px alert-circle, Caption), as the Education sheet's. */
export function InlineAlert({
  alert,
  actionRef,
  slot,
  conflictText,
  onReload,
  onRetry,
}: {
  alert: InlineAlertState;
  actionRef: RefObject<HTMLButtonElement | null>;
  /** `data-slot` prefix: `<slot>-conflict` / `<slot>-failure`. */
  slot: string;
  conflictText: string;
  onReload: () => void;
  /** Retry was pressed (the caller clears the alert and runs `alert.retry`). */
  onRetry: () => void;
}) {
  return (
    <div
      key={alert.tick}
      role="alert"
      data-slot={alert.kind === "conflict" ? `${slot}-conflict` : `${slot}-failure`}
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
