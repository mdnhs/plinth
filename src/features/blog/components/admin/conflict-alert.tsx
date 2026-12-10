// client: the alert's Reload (with its confirm) and Try again; focus moves only after the owner's own action (BLG-041)
"use client";

import { useEffect, useRef, useState } from "react";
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

/**
 * The editor's inline alerts (BLG-041; undrawn, the inline alert look of the Education sheet): a 409 "This post
 * changed in another tab. Reload to see the latest." with Reload (autosave stopped, the text kept until Reload), or
 * a 413 "This post is too large to save" (autosave stopped, no retry loop, the text kept) with one "Try again".
 * `role="alert"` announces it; focus moves to the action only when the owner's own action (Publish, Schedule, a ⋯
 * item) got the answer, never for a background autosave, so typing goes on into the editor. Reload asks first while
 * the editor holds edits the server does not have.
 */
export function ConflictAlert({
  kind,
  onReload,
  onRetry,
  focusOnShow = false,
  hasLocalEdits = false,
}: {
  kind: "conflict" | "too_large";
  onReload: () => void;
  /** Too large: one more save after the owner shortened the post. */
  onRetry: () => void;
  /** The owner's action got this answer: its action button takes focus. */
  focusOnShow?: boolean;
  /** The editor differs from the last saved post: Reload confirms that those edits go. */
  hasLocalEdits?: boolean;
}) {
  const action = useRef<HTMLButtonElement>(null);
  const [confirming, setConfirming] = useState(false);
  useEffect(() => {
    if (focusOnShow) action.current?.focus();
  }, [focusOnShow, kind]);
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
        <Button
          ref={action}
          variant="outline"
          onClick={() => (hasLocalEdits ? setConfirming(true) : onReload())}
        >
          Reload
        </Button>
      ) : (
        <Button ref={action} variant="outline" onClick={onRetry}>
          Try again
        </Button>
      )}
      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent>
          <DialogHeader tone="warning" icon="alert-circle">
            <DialogTitle>Reload the latest version?</DialogTitle>
            <DialogDescription>
              The changes in this tab that were not saved are replaced by the latest saved post.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirming(false)}>
              Keep editing
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setConfirming(false);
                onReload();
              }}
            >
              Reload
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
