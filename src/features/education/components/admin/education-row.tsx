// client: a list row bound to the list's reorder state and the sheet opener (EDU-030, EDU-031)
"use client";

import { useId, type KeyboardEvent, type PointerEvent } from "react";
import { Icon } from "@/shared/ui/icon/icon";
import { IconButton } from "@/shared/ui/icon-button";
import { StatusBadge } from "@/shared/ui/status-badge";
import { adminYears, institutionLine } from "../../lib/format";
import { entryLabel } from "../../lib/admin";
import type { AdminEducation } from "../../schemas/education";

export type EducationRowProps = {
  entry: AdminEducation;
  /** No move can happen (one entry): the handle is `aria-disabled` (OD-151, OD-164), drawn as `97:3153` (not dimmed). */
  reorderDisabled: boolean;
  /** At a list end, the one move that is possible ("Can move down only"), read as the handle's description (OD-171). */
  moveHint: string | null;
  moving: boolean;
  pickedUp: boolean;
  rowRef: (el: HTMLElement | null) => void;
  onHandlePointerDown: (event: PointerEvent<HTMLElement>) => void;
  onHandleKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  onEdit: (opener: HTMLElement) => void;
};

/**
 * Row `97:3153` (1102x76): padding 16, gap 16, `surface-subtle` as drawn; drag handle 18, the 40px `muted` icon
 * tile (radius md, padding 10, 20px mortarboard-01: always the icon, OD-159), degree (Label/Strong) over
 * `Institution · Location` (Caption, gap 2), the years (Body/Small, en dash), the Status badge (Published when
 * shown, Draft when hidden, OD-158) and the 44px Edit icon button.
 */
export function EducationRow({
  entry,
  reorderDisabled,
  moveHint,
  moving,
  pickedUp,
  rowRef,
  onHandlePointerDown,
  onHandleKeyDown,
  onEdit,
}: EducationRowProps) {
  const label = entryLabel(entry);
  const hintId = useId();
  return (
    <li
      ref={rowRef}
      data-slot="education-row"
      data-moving={moving || undefined}
      className="flex items-center gap-space-4 border-b border-border bg-surface-subtle p-space-4 last:border-b-0 data-[moving]:bg-accent"
    >
      <button
        type="button"
        aria-label={`Reorder ${label}`}
        aria-pressed={pickedUp}
        aria-disabled={reorderDisabled || undefined}
        aria-describedby={moveHint ? hintId : undefined}
        data-slot="education-row-handle"
        onPointerDown={(e) => {
          if (!reorderDisabled) onHandlePointerDown(e);
        }}
        onKeyDown={(e) => {
          if (!reorderDisabled) onHandleKeyDown(e);
        }}
        className="flex size-[18px] shrink-0 cursor-grab touch-none items-center justify-center rounded-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-focus active:cursor-grabbing aria-disabled:cursor-not-allowed"
      >
        <Icon name="drag-drop-vertical" size={18} />
      </button>
      {moveHint ? (
        <span id={hintId} className="sr-only">
          {moveHint}
        </span>
      ) : null}
      <span
        data-slot="education-row-icon"
        className="flex shrink-0 rounded-md bg-muted p-space-2-5 text-foreground"
      >
        <Icon name="mortarboard-01" size={20} />
      </span>
      <div data-slot="education-row-text" className="flex min-w-px flex-1 flex-col gap-space-0-5">
        <span
          data-slot="education-row-degree"
          className="truncate text-label-strong leading-[19px] text-foreground"
        >
          {label}
        </span>
        <span
          data-slot="education-row-institution"
          className="truncate text-caption leading-4 text-muted-foreground"
        >
          {institutionLine(entry)}
        </span>
      </div>
      <span
        data-slot="education-row-years"
        className="shrink-0 text-body-small whitespace-nowrap text-foreground"
      >
        {adminYears(entry)}
      </span>
      <StatusBadge status={entry.visible ? "published" : "draft"} />
      <IconButton
        icon="pencil-edit-02"
        size="lg"
        label={`Edit ${label}`}
        data-slot="education-row-edit"
        onClick={(e) => onEdit(e.currentTarget)}
      />
    </li>
  );
}
