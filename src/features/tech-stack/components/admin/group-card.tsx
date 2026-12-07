// client: a group card binds its handle, its ⋯ menu and its tiles' reorder to the page state (TEC-031, TEC-034..TEC-036)
"use client";

import { useId, useRef, type KeyboardEvent, type PointerEvent, type Ref } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import { Icon } from "@/shared/ui/icon/icon";
import { countLabel } from "../../lib/format";
import type { AdminGroup, AdminTechnology } from "../../schemas/tech-stack";
import { AddTile } from "./add-tile";
import { MobileTileHint } from "./mobile-tech-stack";
import { TechTile } from "./tech-tile";
import { useTileReorder } from "./use-tech-stack-reorder";

export type GroupCardProps = {
  group: AdminGroup;
  /** No move can happen (one group, offline): the handle is `aria-disabled` (OD-171). */
  handleDisabled: boolean;
  /** "Can move down only" / "Can move up only" at the ends (OD-171), else null. */
  handleHint: string | null;
  pickedUp: boolean;
  moving: boolean;
  cardRef: (el: HTMLElement | null) => void;
  handleRef: Ref<HTMLButtonElement>;
  onHandlePointerDown: (event: PointerEvent<HTMLElement>) => void;
  onHandleKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  /** Move up / Move down in the ⋯ menu (disabled at the ends). */
  canMoveUp: boolean;
  canMoveDown: boolean;
  onOpenTechnology: (id: string, opener: HTMLElement) => void;
  onAddTechnology: (opener: HTMLElement) => void;
  onRename: (opener: HTMLElement) => void;
  onMove: (step: -1 | 1) => void;
  onDelete: (opener: HTMLElement) => void;
  onTilesPreview: (next: AdminTechnology[]) => void;
  onTilesCommit: (next: AdminTechnology[], previous: AdminTechnology[]) => void;
  /** Offline: the tiles cannot be reordered (as the group handle). */
  tilesDisabled: boolean;
  /** Below lg the ⋯ opens the page's actions sheet instead of the menu (TEC-050). */
  onMobileActions: (opener: HTMLElement) => void;
};

/**
 * Group card (`97:2805`): radius xl, 1px `border`, `card`, Shadow/sm. Header `97:2806`: padding 16/12/16/16, gap 10,
 * bottom `border`; 18px drag handle, name (Heading/H4), "N items" (Caption `muted-foreground`, every technology
 * including hidden ones, OD-181) and ⋯ More `105:4598` (32, padding 6, radius md, a 44px hit area). Grid `97:2822`:
 * padding 16, gap 12, the tiles in order then the Add tile; tiles in one row share its height (122 with a hint).
 */
export function GroupCard({
  group,
  handleDisabled,
  handleHint,
  pickedUp,
  moving,
  cardRef,
  handleRef,
  onHandlePointerDown,
  onHandleKeyDown,
  canMoveUp,
  canMoveDown,
  onOpenTechnology,
  onAddTechnology,
  onRename,
  onMove,
  onDelete,
  onTilesPreview,
  onTilesCommit,
  tilesDisabled,
  onMobileActions,
}: GroupCardProps) {
  const hintId = useId();
  const titleId = useId();
  const {
    movingId,
    bindTouchArea,
    onTilePointerDown,
    onTileLongPress,
    onContextMenu,
    announcement,
    onTileKeyDown,
    registerTile,
    keepFocus,
  } = useTileReorder({
    group,
    onPreview: onTilesPreview,
    onCommit: onTilesCommit,
    disabled: tilesDisabled,
  });
  // The ⋯ trigger, the opener of the menu's dialogs (Radix returns focus to it when the menu closes).
  const moreRef = useRef<HTMLButtonElement>(null);

  return (
    <section
      ref={cardRef}
      aria-labelledby={titleId}
      data-slot="tech-group-card"
      data-moving={moving || undefined}
      className="overflow-hidden rounded-xl border border-border bg-card shadow-sm data-[moving]:ring-focus"
    >
      <div
        data-slot="tech-group-header"
        className="flex items-center gap-space-2-5 border-b border-border py-space-4 pr-space-3 pl-space-4"
      >
        <button
          ref={handleRef}
          type="button"
          aria-label={`Reorder ${group.name}`}
          aria-pressed={pickedUp}
          aria-disabled={handleDisabled || undefined}
          aria-describedby={handleHint ? hintId : undefined}
          data-slot="tech-group-handle"
          onPointerDown={(e) => {
            if (!handleDisabled) onHandlePointerDown(e);
          }}
          onKeyDown={(e) => {
            if (!handleDisabled) onHandleKeyDown(e);
          }}
          className="flex size-[18px] shrink-0 cursor-grab touch-none items-center justify-center rounded-xs max-lg:hidden text-muted-foreground outline-none hover:text-foreground focus-visible:ring-focus active:cursor-grabbing aria-disabled:cursor-not-allowed"
        >
          <Icon name="drag-drop-vertical" size={18} />
        </button>
        {handleHint ? (
          <span id={hintId} className="sr-only">
            {handleHint}
          </span>
        ) : null}
        <h2
          id={titleId}
          data-slot="tech-group-name"
          className="min-w-0 truncate text-heading-h4 leading-[19px] text-foreground"
        >
          {group.name}
        </h2>
        <span
          data-slot="tech-group-count"
          className="shrink-0 text-caption leading-4 whitespace-nowrap text-muted-foreground"
        >
          {countLabel(group.technologies.length, "item")}
        </span>
        <span aria-hidden="true" className="min-w-px flex-1" />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              ref={moreRef}
              type="button"
              aria-label={`${group.name} actions`}
              data-slot="tech-group-more"
              className="relative flex shrink-0 cursor-pointer rounded-md p-space-1-5 text-foreground outline-none after:absolute after:-inset-1.5 hover:bg-accent focus-visible:ring-focus data-[state=open]:bg-accent max-lg:hidden"
            >
              <Icon name="more-horizontal" size={20} />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" data-testid="tech-group-menu">
            <DropdownMenuItem icon="pencil-edit-02" onSelect={() => onRename(moreRef.current!)}>
              Rename
            </DropdownMenuItem>
            <DropdownMenuItem icon="plus-sign" onSelect={() => onAddTechnology(moreRef.current!)}>
              Add technology
            </DropdownMenuItem>
            <DropdownMenuItem icon="arrow-up-01" disabled={!canMoveUp} onSelect={() => onMove(-1)}>
              Move up
            </DropdownMenuItem>
            <DropdownMenuItem
              icon="arrow-down-01"
              disabled={!canMoveDown}
              onSelect={() => onMove(1)}
            >
              Move down
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              icon="delete-02"
              destructive
              onSelect={() => onDelete(moreRef.current!)}
            >
              Delete group
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {/* Below lg (TEC-050, OD-183): the same ⋯ opens the shared actions sheet (one of the two is display: none). */}
        <button
          type="button"
          aria-label={`${group.name} actions`}
          data-slot="tech-group-more-mobile"
          onClick={(event) => onMobileActions(event.currentTarget)}
          className="relative flex shrink-0 cursor-pointer rounded-md p-space-1-5 text-foreground outline-none after:absolute after:-inset-1.5 hover:bg-accent focus-visible:ring-focus lg:hidden"
        >
          <Icon name="more-horizontal" size={20} />
        </button>
      </div>
      <p className="sr-only" aria-live="polite" data-slot="tech-group-live-region">
        {announcement}
      </p>
      <ul
        ref={bindTouchArea}
        aria-label={`${group.name} technologies`}
        data-slot="tech-group-grid"
        // Below sm the sides are 10, not 16: three 104px tiles and two 12px gaps (336) fit the 358 card (TEC-050,
        // OD-183); from sm (768 included) the drawn 16 of `97:2822` fits.
        className="flex flex-wrap gap-space-3 p-space-4 max-sm:px-[10px]"
      >
        {group.technologies.map((tech) => (
          <TechTile
            key={tech.id}
            technology={tech}
            onOpen={(opener) => onOpenTechnology(tech.id, opener)}
            moving={movingId === tech.id}
            tileRef={registerTile(tech.id)}
            onReorderPointerDown={(event) => {
              // A mouse drags at once; a touch or pen press lifts the tile only after a long press, so a tap still
              // opens it and a swipe still scrolls the page (TEC-050).
              if (event.pointerType === "mouse") onTilePointerDown(tech.id, event);
              else onTileLongPress(tech.id, event);
            }}
            onContextMenu={onContextMenu}
            onReorderKeyDown={(event) => {
              onTileKeyDown(tech.id, event);
              if (event.defaultPrevented) keepFocus(tech.id);
            }}
          />
        ))}
        <AddTile groupName={group.name} onAdd={onAddTechnology} />
      </ul>
      {group.technologies.length >= 2 && !tilesDisabled ? <MobileTileHint /> : null}
    </section>
  );
}
