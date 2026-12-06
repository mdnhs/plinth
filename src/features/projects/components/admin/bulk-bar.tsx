// client: the bulk actions bar's buttons call back into the list's selection state (PRJ-033)
"use client";

import { Icon } from "@/shared/ui/icon/icon";
import type { IconName } from "@/shared/ui/icon/icons";

const ACTION =
  "inline-flex shrink-0 cursor-pointer items-center gap-space-1-5 rounded-sm px-space-2-5 py-space-1-5 text-label-small leading-[18px] outline-none hover:bg-primary-foreground/10 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50";

function BulkButton({
  icon,
  label,
  onClick,
  disabled,
  destructive,
  width,
}: {
  icon: IconName;
  label: string;
  /** Pinned to Figma: Chrome sets the Manrope labels about 1px narrower. */
  width: string;
  onClick: () => void;
  disabled?: boolean;
  destructive?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      data-slot="project-bulk-action"
      className={`${ACTION} ${width} ${destructive ? "text-destructive-border" : "text-primary-foreground"}`}
    >
      <Icon name={icon} size={16} />
      {label}
    </button>
  );
}

/**
 * Bulk actions bar `94:2160` (PRJ-033): `primary`, radius lg, padding 6/8/6/16, gap 12; the count in Label/Strong
 * `primary-foreground`; Publish, Move to drafts and Delete (`destructive-border` text) and the clear (×) button.
 */
export function BulkBar({
  count,
  busy,
  onPublish,
  onUnpublish,
  onDelete,
  onClear,
}: {
  count: number;
  busy: boolean;
  onPublish: () => void;
  onUnpublish: () => void;
  onDelete: () => void;
  onClear: () => void;
}) {
  return (
    <div
      role="region"
      aria-label="Bulk actions"
      data-slot="project-bulk-bar"
      className="flex items-center gap-space-3 rounded-lg bg-primary py-space-1-5 pr-space-2 pl-space-4"
    >
      <p
        aria-live="polite"
        className="min-w-px flex-1 text-label-strong leading-[19px] text-primary-foreground"
      >
        {count} {count === 1 ? "project" : "projects"} selected
      </p>
      <BulkButton
        icon="checkmark-circle-02"
        label="Publish"
        width="w-[87px]"
        onClick={onPublish}
        disabled={busy}
      />
      <BulkButton
        icon="note-edit"
        label="Move to drafts"
        width="w-[130px]"
        onClick={onUnpublish}
        disabled={busy}
      />
      <BulkButton
        icon="delete-02"
        label="Delete"
        width="w-[83px]"
        onClick={onDelete}
        disabled={busy}
        destructive
      />
      <button
        type="button"
        aria-label="Clear selection"
        onClick={onClear}
        data-slot="project-bulk-clear"
        className="inline-flex shrink-0 cursor-pointer rounded-sm p-space-1-5 text-primary-foreground outline-none hover:bg-primary-foreground/10 focus-visible:ring-focus"
      >
        <Icon name="cancel-01" size={16} />
      </button>
    </div>
  );
}
