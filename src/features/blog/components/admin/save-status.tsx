// client: the relative save time ticks every few seconds (BLG-041)
"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/shared/ui/icon/icon";
import { saveStatusLine, wordsLabel, type SaveStatus as Status } from "../../lib/admin";

/**
 * Save status `98:3460` (BLG-041): the centred status line of the editor bar (a 14px check in `brand` when saved,
 * Caption `muted-foreground`), a polite live region; the error line adds Retry.
 */
export function SaveStatus({
  status,
  onRetry,
  align = "center",
}: {
  status: Status;
  onRetry: () => void;
  /** `start`: the Mobile Action Bar's status line (BLG-052). */
  align?: "center" | "start";
}) {
  const [now, setNow] = useState(() => new Date());
  const ticking = status.kind === "saved";
  useEffect(() => {
    if (!ticking) return;
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, [ticking]);
  const text = saveStatusLine(status, now);
  const warn = status.kind === "error" || status.kind === "too_large" || status.kind === "conflict";
  return (
    <div
      data-slot="blog-save-status"
      data-state={status.kind}
      className={`flex min-w-px flex-1 items-center gap-space-1-5 overflow-hidden ${align === "center" ? "justify-center" : "justify-start"}`}
    >
      {status.kind === "saved" ? (
        <Icon name="checkmark-circle-02" size={14} className="shrink-0 text-brand" />
      ) : warn ? (
        <Icon name="alert-circle" size={14} className="shrink-0 text-destructive" />
      ) : null}
      {/* The live region reads the state once; the ticking time is visual only. */}
      <span role="status" aria-live="polite" className="sr-only">
        {status.kind === "saved" ? `Draft saved · ${wordsLabel(status.words)}` : text}
      </span>
      <p
        aria-hidden="true"
        data-slot="blog-save-status-text"
        className={`truncate text-caption ${warn ? "text-destructive" : "text-muted-foreground"}`}
      >
        {text}
      </p>
      {status.kind === "error" ? (
        <>
          <span aria-hidden="true" className="text-caption text-destructive">
            ·
          </span>
          <button
            type="button"
            onClick={onRetry}
            className="cursor-pointer rounded-xs text-caption text-destructive underline underline-offset-2 outline-none focus-visible:ring-focus"
          >
            Retry
          </button>
        </>
      ) : null}
    </div>
  );
}
