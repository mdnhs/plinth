// client: the mobile group actions sheet opens from state and runs the page's group handlers (TEC-050)
"use client";

import { ActionsSheet, ActionsSheetItem } from "@/features/content-editor/client";
import { Icon } from "@/shared/ui/icon/icon";
import { Sheet } from "@/shared/ui/sheet";
import { countLabel } from "../../lib/format";
import type { AdminGroup } from "../../schemas/tech-stack";

export type MobileGroupActionsProps = {
  /** The group whose ⋯ was pressed (null: closed). */
  group: AdminGroup | null;
  /** Its place in the group order (Move up / Move down are disabled at the ends). */
  index: number;
  count: number;
  onOpenChange: (open: boolean) => void;
  /** The ⋯ button that opened the sheet: focus returns there on close, and the dialogs it opens return to it. */
  opener: () => HTMLElement | null;
  onRename: (opener: HTMLElement) => void;
  onAddTechnology: (opener: HTMLElement) => void;
  onMove: (step: -1 | 1) => void;
  onDelete: (opener: HTMLElement) => void;
};

/**
 * Mobile — group actions (TEC-050, OD-183; undrawn, the shared `· Actions (sheet)` `108:5278` look of the Experience
 * and Projects lists): title = the group name, subtitle "N items"; Rename, Add technology, Move up, Move down (the
 * group order on mobile, where the cards have no drag handle; disabled at the ends), separator, Delete group. The
 * rows run the desktop ⋯ menu's handlers (TEC-036), so the dialogs, the order queue and its 409 reload are the same.
 */
export function MobileGroupActions({
  group,
  index,
  count,
  onOpenChange,
  opener,
  onRename,
  onAddTechnology,
  onMove,
  onDelete,
}: MobileGroupActionsProps) {
  const from = () => opener() ?? document.body;
  return (
    <Sheet open={group !== null} onOpenChange={onOpenChange}>
      {group ? (
        <ActionsSheet
          slotPrefix="tech-group"
          returnFocus={opener}
          title={group.name}
          subtitle={countLabel(group.technologies.length, "item")}
        >
          <ActionsSheetItem icon="pencil-edit-02" onClick={() => onRename(from())}>
            Rename
          </ActionsSheetItem>
          <ActionsSheetItem icon="plus-sign" onClick={() => onAddTechnology(from())}>
            Add technology
          </ActionsSheetItem>
          <ActionsSheetItem icon="arrow-up-01" disabled={index <= 0} onClick={() => onMove(-1)}>
            Move up
          </ActionsSheetItem>
          <ActionsSheetItem
            icon="arrow-down-01"
            disabled={index >= count - 1}
            onClick={() => onMove(1)}
          >
            Move down
          </ActionsSheetItem>
          <ActionsSheetItem icon="delete-02" destructive separated onClick={() => onDelete(from())}>
            Delete group
          </ActionsSheetItem>
        </ActionsSheet>
      ) : null}
    </Sheet>
  );
}

/**
 * The mobile reorder hint (TEC-050; the `108:5218` look of the Experience list): 16px drag-drop-vertical and Caption
 * `muted-foreground`, 4 in from the tiles, gap 6. Shown below lg in a group with two or more technologies; the
 * sides follow the grid's (10 below sm, OD-183; 16 elsewhere).
 */
export function MobileTileHint() {
  return (
    <p
      data-slot="tech-mobile-hint"
      className="flex items-center gap-space-1-5 pr-space-4 pb-space-4 pl-space-5 max-sm:pr-[10px] max-sm:pl-[14px] text-caption leading-4 text-muted-foreground lg:hidden"
    >
      <Icon name="drag-drop-vertical" size={16} className="shrink-0" />
      Long-press a logo to reorder
    </p>
  );
}
