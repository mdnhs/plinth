import Link from "next/link";
import type { MouseEvent, ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";
import type { SaveStatus as Status } from "../../lib/admin";
import { BEFORE_PUBLISHING_ID } from "./before-publishing";
import { SaveStatus } from "./save-status";

/**
 * Editor bar `98:3455` (BLG-036): `background`, bottom stroke, padding 12/24, gap 12: "All posts" (16px arrow,
 * Label/Small `muted-foreground`), the centred save status, Preview (ghost, eye), Schedule (outline, calendar; or
 * Unschedule; hidden for a published post; widths pinned to the drawn 104 / 116 / 77, Chrome sets the labels about
 * 1px narrower) and Publish (primary; "Publish changes" for a published post; drawn at 50%
 * while a blocking check fails, still pressable so it can point at the field to fix).
 */
export function EditorBar({
  backHref,
  onBack,
  status,
  onRetry,
  onPreview,
  previewDisabled,
  schedule,
  publishLabel,
  publishBlocked,
  publishDisabled,
  onPublish,
}: {
  backHref: string;
  onBack: (event: MouseEvent<HTMLAnchorElement>) => void;
  status: Status;
  onRetry: () => void;
  onPreview: () => void;
  previewDisabled: boolean;
  /** The Schedule popover (its trigger is the bar button), Unschedule, or nothing. */
  schedule: ReactNode;
  publishLabel: string;
  /** A blocking check fails: drawn at 50% (`aria-disabled`), pressing it shows what to fix (BLG-042). */
  publishBlocked: boolean;
  /** Offline, nothing to publish, or a save stopped: really disabled. */
  publishDisabled: boolean;
  onPublish: () => void;
}) {
  return (
    <div
      data-slot="blog-editor-bar"
      className="sticky top-16 z-30 flex items-center max-lg:hidden gap-space-3 border-b border-border bg-background px-space-6 py-space-3"
    >
      <Link
        href={backHref}
        onClick={onBack}
        data-slot="blog-editor-back"
        className="inline-flex min-w-[73px] shrink-0 items-center gap-space-1 rounded-xs text-label-small text-muted-foreground outline-none hover:text-foreground focus-visible:ring-focus"
      >
        <Icon name="arrow-left-01" size={16} />
        All posts
      </Link>
      <SaveStatus status={status} onRetry={onRetry} />
      <Button
        variant="ghost"
        leadingIcon="view"
        data-slot="blog-editor-preview"
        className="min-w-[104px]"
        disabled={previewDisabled}
        onClick={onPreview}
      >
        Preview
      </Button>
      {schedule}
      <Button
        data-slot="blog-editor-publish"
        aria-describedby={BEFORE_PUBLISHING_ID}
        aria-disabled={publishBlocked || undefined}
        disabled={publishDisabled}
        onClick={onPublish}
        className={publishBlocked ? "min-w-[77px] opacity-50" : "min-w-[77px]"}
      >
        {publishLabel}
      </Button>
    </div>
  );
}
