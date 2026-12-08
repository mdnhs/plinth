// client: the mobile editor's Post settings button and its Mobile Action Bar with Schedule and Publish (BLG-052)
"use client";

import type { MouseEvent } from "react";
import { MobileActionBar } from "@/shared/ui/admin/mobile-action-bar";
import { Icon } from "@/shared/ui/icon/icon";
import type { SaveStatus as Status } from "../../lib/admin";
import { SaveStatus } from "./save-status";

export type MobileEditorBarProps = {
  status: Status;
  onRetry: () => void;
  /** "Schedule" (opens the schedule sheet), "Unschedule", or nothing for a published post. */
  schedule: { label: "Schedule" | "Unschedule"; onClick: () => void } | null;
  publishLabel: string;
  /** A blocking check fails: drawn at 50%, still pressable (BLG-042). */
  publishBlocked: boolean;
  /** Offline, nothing to publish, busy or a save stopped. */
  disabled: boolean;
  onPublish: () => void;
};

/**
 * The Mobile Action Bar of the editor (BLG-052; `107:4960` / `109:4927`): the status line of BLG-041 (the same live
 * region as the desktop editor bar), Schedule (or Unschedule) as the secondary text link where Discard sits, and one
 * full-width primary Publish ("Publish changes" for a published post).
 */
export function MobileEditorBar({
  status,
  onRetry,
  schedule,
  publishLabel,
  publishBlocked,
  disabled,
  onPublish,
}: MobileEditorBarProps) {
  return (
    <MobileActionBar
      state="idle"
      status={<SaveStatus status={status} onRetry={onRetry} align="start" />}
      statusAction={schedule ?? undefined}
      single={{ label: publishLabel, busyLabel: publishLabel }}
      blocked={publishBlocked}
      disabled={disabled}
      onPublish={onPublish}
    />
  );
}

/**
 * "Post settings" below the body (BLG-052): a full-width outline row (44 high, the settings icon, a chevron) that
 * opens the settings sheet.
 */
export function PostSettingsButton({
  onClick,
}: {
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button
      type="button"
      data-slot="blog-mobile-settings-button"
      aria-haspopup="dialog"
      onClick={onClick}
      className="flex min-h-11 w-full cursor-pointer items-center gap-space-2-5 rounded-md border border-input bg-background px-space-4 py-space-2-5 text-label-small text-foreground outline-none hover:bg-accent focus-visible:ring-focus active:bg-border"
    >
      <Icon name="settings-01" size={18} className="shrink-0" />
      <span className="min-w-px flex-1 text-left">Post settings</span>
      <Icon name="arrow-right-02" size={16} className="shrink-0 text-muted-foreground" />
    </button>
  );
}
