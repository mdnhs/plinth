// client: the alert's Reload button takes focus when the alert appears (BLG-041, BLG-042)
"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";

/**
 * The editor's inline alerts (BLG-041; undrawn, the inline alert look of the Education sheet): a 409 "This post
 * changed in another tab. Reload to see the latest." with Reload (autosave stopped, the text kept until Reload), or
 * a 413 "This post is too large to save" (autosave stopped, no retry loop, the text kept).
 */
export function ConflictAlert({
  kind,
  onReload,
  onRetry,
}: {
  kind: "conflict" | "too_large";
  onReload: () => void;
  /** Too large: one more save after the owner shortened the post. */
  onRetry: () => void;
}) {
  const action = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (kind === "conflict") action.current?.focus();
  }, [kind]);
  return (
    <div
      role="alert"
      data-slot={kind === "conflict" ? "blog-conflict" : "blog-too-large"}
      className="flex items-center gap-space-3 rounded-lg border border-destructive-border bg-destructive-subtle px-space-3-5 py-space-2-5 text-caption leading-4 text-destructive-strong"
    >
      <Icon name="alert-circle" size={16} className="shrink-0" />
      <span className="min-w-px flex-1">
        {kind === "conflict"
          ? "This post changed in another tab. Reload to see the latest."
          : "This post is too large to save. Your text is kept here: shorten the post or remove some images, then try again."}
      </span>
      {kind === "conflict" ? (
        <Button ref={action} variant="outline" onClick={onReload}>
          Reload
        </Button>
      ) : (
        <Button variant="outline" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
