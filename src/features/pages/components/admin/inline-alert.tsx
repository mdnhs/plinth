// client: the save alert focuses its action (Reload or Retry) when it appears (PGS-032, PGS-034)
"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { AdminFetchResult } from "@/features/admin-shell/client";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";

type Failure = Extract<AdminFetchResult<unknown>, { ok: false }>;

/** A 409 with Reload, or another failure with Retry (never a toast, OD-47 (a)); `tick` re-announces a repeat. */
export type SaveAlert =
  { kind: "conflict"; tick: number } | { kind: "failed"; tick: number; text: string };

/** The failure line of a save that could not be done. */
export function failureText(res: Failure, subject: string): string {
  if (res.kind === "network")
    return `Couldn't save ${subject}. Check your connection and try again.`;
  if (res.kind === "rate_limited") {
    const minutes = Math.max(1, Math.ceil(res.retryAfterSeconds / 60));
    return `Too many attempts. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`;
  }
  return `Couldn't save ${subject}. Try again.`;
}

export function useSaveAlert() {
  const [alert, setAlert] = useState<SaveAlert | null>(null);
  const actionRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (alert) actionRef.current?.focus();
  }, [alert]);
  const show = useCallback(
    (next: { kind: "conflict" } | { kind: "failed"; text: string }) =>
      setAlert((prev) => ({ ...next, tick: (prev?.tick ?? 0) + 1 }) as SaveAlert),
    [],
  );
  return { alert, clear: useCallback(() => setAlert(null), []), show, actionRef };
}

/** The alert row (`destructive-subtle`, 16px alert-circle, Caption), as the Education and Tech stack alerts. */
export function SaveAlertRow({
  alert,
  actionRef,
  slot,
  conflictText,
  onReload,
  onRetry,
}: {
  alert: SaveAlert;
  actionRef: RefObject<HTMLButtonElement | null>;
  slot: string;
  conflictText: string;
  onReload: () => void;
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
      <Button
        ref={actionRef}
        variant="outline"
        onClick={alert.kind === "conflict" ? onReload : onRetry}
      >
        {alert.kind === "conflict" ? "Reload" : "Retry"}
      </Button>
    </div>
  );
}
