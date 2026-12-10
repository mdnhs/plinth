// client: posts the retry and reloads
"use client";

import { useState } from "react";
import { Icon } from "@/shared/ui/icon/icon";

/**
 * The error card's "Retry" (`56:758`, Button / Outline: padding 8/14, gap 8, 1px `input` border, radius-md, the
 * 16px refresh icon, Label/Small; at least the drawn 88 wide, as Chrome sets the label about 1px narrower): posts
 * the empty public Retry (GHB-035, throttled to one GitHub request per 10 minutes), shows its loading state, then
 * reloads the page whatever the answer (OD-268). It never shows a reason (OD-270) and never calls GitHub itself.
 */
export function RetryButton() {
  const [busy, setBusy] = useState(false);

  async function retry() {
    setBusy(true);
    try {
      await fetch("/api/github/refresh", { method: "POST", credentials: "same-origin" });
    } catch {
      // A refused or failed request still reloads: the page shows whatever is stored now.
    }
    window.location.reload();
  }

  return (
    <button
      type="button"
      data-slot="github-retry"
      disabled={busy}
      aria-busy={busy}
      onClick={() => void retry()}
      className="inline-flex min-w-[88px] shrink-0 cursor-pointer items-center justify-center gap-space-2 rounded-md border border-input bg-background px-space-3-5 py-space-2 text-label-small whitespace-nowrap text-foreground outline-none select-none hover:bg-accent active:bg-border focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--brand)_30%,transparent)] focus-visible:focus-forced disabled:pointer-events-none disabled:opacity-50"
    >
      <Icon name="refresh" size={16} className={busy ? "motion-safe:animate-spin" : undefined} />
      Retry
    </button>
  );
}
