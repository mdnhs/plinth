// client: long-press and keyboard reorder of the mobile cards and the card that opens the editor sheet (EDU-050)
"use client";

import { useId } from "react";
import { Button } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/empty-state";
import { Icon } from "@/shared/ui/icon/icon";
import { StatusBadge } from "@/shared/ui/status-badge";
import { entryLabel } from "../../lib/admin";
import { adminYears } from "../../lib/format";
import type { AdminEducation } from "../../schemas/education";
import { useEducationReorder } from "./use-education-reorder";

export type MobileEducationListProps = {
  /** Every entry, in order. */
  items: AdminEducation[];
  onPreview: (next: AdminEducation[]) => void;
  onCommit: (next: AdminEducation[], previous: AdminEducation[]) => void;
  /** A card was pressed: open its editor (`?edit=<id>`); focus returns to `opener` on close. */
  onEdit: (id: string, opener: HTMLElement) => void;
  /** The first-run empty state's Add education (`?edit=new`). */
  onAdd: (opener: HTMLElement) => void;
};

/**
 * Mobile — Education (EDU-050; undrawn, OD-166 and OD-172: the Experience card look of `108:5117` without the filter
 * and the ⋯): one card per entry (`card`, 1px `border`, radius xl, padding 14, gap 12): the 44px `muted` icon tile
 * (radius 10, 20px mortarboard-01, OD-159) that is also the keyboard handle ("Reorder <degree>"), the degree
 * (Label/Strong) over `Institution · years` (Caption `muted-foreground`, gap 2) and the Status badge. The whole card
 * opens the editor sheet; a long press lifts it for dragging (no context menu, no page scroll while dragging). The hint
 * "Long-press a card to reorder" (`108:5218` look) shows with two or more entries. The app bar "+" is the shell's,
 * handled by the list (`useMobileAppBar` override).
 */
export function MobileEducationList({
  items,
  onPreview,
  onCommit,
  onEdit,
  onAdd,
}: MobileEducationListProps) {
  const hintBase = useId();
  const { reorder, reorderable, announcement, onHandleKeyDown, moveHint } = useEducationReorder({
    items,
    onPreview,
    onCommit,
  });
  const { bindTouchArea, register, onLongPressPointerDown, onContextMenu, movingId, keyboardId } =
    reorder;

  return (
    <div data-testid="education-mobile-list" className="flex flex-col gap-space-4">
      <h1 className="sr-only">Education</h1>
      <p className="sr-only" aria-live="polite" data-slot="education-mobile-live-region">
        {announcement}
      </p>

      {items.length === 0 ? (
        <div
          data-slot="education-mobile-empty"
          className="overflow-hidden rounded-xl border border-border bg-card"
        >
          <EmptyState
            icon="mortarboard-01"
            title="No education yet"
            description="Add a degree, course or certificate. It appears in the Education section of your homepage."
            action={
              <Button leadingIcon="plus-sign" onClick={(e) => onAdd(e.currentTarget)}>
                Add education
              </Button>
            }
          />
        </div>
      ) : (
        <ul
          aria-label="Education entries"
          ref={bindTouchArea}
          className="flex flex-col gap-space-4"
        >
          {items.map((item, index) => {
            const label = entryLabel(item);
            const hint = moveHint(index);
            const hintId = `${hintBase}-${item.id}`;
            return (
              <li
                key={item.id}
                ref={register(item.id)}
                data-testid="education-mobile-card"
                data-moving={movingId === item.id || undefined}
                onPointerDown={(e) => onLongPressPointerDown(item.id, e)}
                // A button's text selection or an image would start the browser's own drag and cancel the move.
                onDragStart={(e) => e.preventDefault()}
                // Android's long-press menu would cover a held or lifted card.
                onContextMenu={(e) => onContextMenu(e)}
                className="relative flex items-center gap-space-3 rounded-xl border border-border bg-card p-[14px] select-none [-webkit-touch-callout:none] has-[[data-slot=education-mobile-card-edit]:focus-visible]:ring-focus data-[moving]:z-10 data-[moving]:border-accent-500 data-[moving]:shadow-lg"
              >
                {/* The icon tile is the keyboard handle: a transparent button over it, above the card's press area. */}
                <div className="relative flex shrink-0">
                  <span
                    data-slot="education-mobile-card-icon"
                    className="flex size-11 items-center justify-center rounded-[10px] bg-muted text-foreground"
                  >
                    <Icon name="mortarboard-01" size={20} />
                  </span>
                  <button
                    type="button"
                    aria-label={`Reorder ${label}`}
                    aria-pressed={keyboardId === item.id}
                    aria-disabled={!reorderable || undefined}
                    aria-describedby={hint ? hintId : undefined}
                    data-slot="education-mobile-card-handle"
                    onKeyDown={(e) => onHandleKeyDown(item.id, e)}
                    className="absolute inset-0 z-10 cursor-grab rounded-[10px] outline-none focus-visible:ring-focus aria-disabled:cursor-default"
                  />
                  {hint ? (
                    <span id={hintId} className="sr-only">
                      {hint}
                    </span>
                  ) : null}
                </div>
                <div
                  data-slot="education-mobile-card-text"
                  className="flex min-w-px flex-1 flex-col gap-space-0-5"
                >
                  <button
                    type="button"
                    aria-label={`Edit ${label}`}
                    data-slot="education-mobile-card-edit"
                    onClick={(e) => onEdit(item.id, e.currentTarget)}
                    className="cursor-pointer truncate text-left text-label-strong leading-[19px] text-foreground outline-none after:absolute after:inset-0 after:rounded-xl"
                  >
                    {label}
                  </button>
                  <span
                    data-slot="education-mobile-card-line"
                    className="truncate text-caption leading-4 text-muted-foreground"
                  >
                    {item.institution} · {adminYears(item)}
                  </span>
                </div>
                <StatusBadge status={item.visible ? "published" : "draft"} />
              </li>
            );
          })}
        </ul>
      )}

      {reorderable ? (
        <p
          data-slot="education-mobile-hint"
          className="flex items-center gap-space-1-5 pl-space-1 text-caption leading-4 text-muted-foreground"
        >
          <Icon name="drag-drop-vertical" size={16} className="shrink-0" />
          Long-press a card to reorder
        </p>
      ) : null}
    </div>
  );
}
