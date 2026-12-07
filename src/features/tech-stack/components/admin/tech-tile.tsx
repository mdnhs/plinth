// client: a tile is the button that opens its sheet and the handle of its pointer and Alt+arrow reorder (TEC-031, TEC-035)
"use client";

import Image from "next/image";
import { useRef, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { Icon } from "@/shared/ui/icon/icon";
import { tileLabel } from "../../lib/admin";
import type { AdminTechnology } from "../../schemas/tech-stack";

export type TechTileProps = {
  technology: AdminTechnology;
  onOpen: (opener: HTMLElement) => void;
  /** This tile is being moved (pointer drag). */
  moving: boolean;
  /** Registers the tile with its group's reorder (the pointer drop measures it). */
  tileRef: (el: HTMLElement | null) => void;
  onReorderPointerDown: (event: PointerEvent<HTMLElement>) => void;
  onReorderKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  /** Keeps the touch context menu off a held or lifted tile (TEC-050). */
  onContextMenu?: (event: MouseEvent<HTMLElement>) => void;
};

/** A click that ends more than this far from its press was a drag, not a click. */
const DRAG_SLOP = 4;

/**
 * Tile (`97:2830` / `97:2908` / `97:2823`, OD-177): 104 wide, at least 96 high (122 with the hint line), padding
 * 14/12/12, gap 10, radius lg, 1px `border` on `background`; the 40px frame (radius md) holds the logo contained at
 * 28px (`97:2909`, no fill), or the missing state (`97:2823`: dashed `destructive-border`, `destructive-subtle` frame
 * with the 18px upload-04, the name and "Upload logo" in `destructive`). Name Label/Small. A hidden technology (OD-179,
 * undrawn) dims its content to 50% and adds "Hidden" (Caption `muted-foreground`). The whole tile is the button.
 */
export function TechTile({
  technology,
  onOpen,
  moving,
  tileRef,
  onReorderPointerDown,
  onReorderKeyDown,
  onContextMenu,
}: TechTileProps) {
  const missing = !technology.logoKey;
  const hidden = !technology.visible;
  const press = useRef<{ x: number; y: number } | null>(null);
  return (
    <li
      ref={tileRef}
      data-slot="tech-tile-item"
      className="flex"
      onContextMenu={onContextMenu}
      // An image or a text selection would start the browser's own drag and cancel the move.
      onDragStart={(event) => event.preventDefault()}
    >
      <button
        type="button"
        data-slot="tech-tile"
        data-missing={missing || undefined}
        data-hidden={hidden || undefined}
        data-moving={moving || undefined}
        onPointerDown={(event) => {
          press.current = { x: event.clientX, y: event.clientY };
          onReorderPointerDown(event);
        }}
        onKeyDown={onReorderKeyDown}
        onClick={(event) => {
          const start = press.current;
          press.current = null;
          // A pointer drag ends with a click on the moved tile: only a press released in place opens the sheet.
          if (
            start &&
            event.detail > 0 &&
            Math.hypot(event.clientX - start.x, event.clientY - start.y) > DRAG_SLOP
          )
            return;
          onOpen(event.currentTarget);
        }}
        className="relative flex min-h-[96px] w-[104px] cursor-pointer touch-manipulation flex-col select-none [-webkit-touch-callout:none] items-center justify-center gap-space-2-5 rounded-lg border border-border bg-background px-space-3 pt-space-3-5 pb-space-3 outline-none hover:bg-accent focus-visible:ring-focus data-[missing]:border-dashed data-[missing]:border-destructive-border data-[moving]:bg-accent"
      >
        <span
          data-slot="tech-tile-content"
          className={`flex w-full flex-col items-center gap-space-2-5 ${hidden ? "opacity-50" : ""}`}
        >
          {missing ? (
            <span
              data-slot="tech-tile-logo"
              className="flex size-10 shrink-0 items-center justify-center rounded-md bg-destructive-subtle text-destructive"
            >
              <Icon name="upload-04" size={18} />
            </span>
          ) : (
            <span
              data-slot="tech-tile-logo"
              className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md"
            >
              {technology.logo ? (
                <Image
                  src={technology.logo.url2x}
                  alt=""
                  width={28}
                  height={28}
                  unoptimized
                  data-slot="tech-tile-image"
                  className="size-7 object-contain"
                />
              ) : null}
            </span>
          )}
          <span
            data-slot="tech-tile-name"
            className="max-w-full truncate text-label-small leading-[18px] text-foreground"
          >
            {/* The button is named by its content (no aria-label, so the visible text never contradicts the name):
                the full name as sr-only text, the visible name hidden from assistive technology (TEC-085). */}
            <span className="sr-only">{tileLabel(technology)}</span>
            <span aria-hidden="true" data-slot="tech-tile-label">
              {technology.name}
            </span>
          </span>
        </span>
        {missing ? (
          // The button's name already says "no logo" (TEC-085): the visible hint is not read twice.
          <span
            aria-hidden="true"
            data-slot="tech-tile-hint"
            className={`text-caption leading-4 text-destructive ${hidden ? "opacity-50" : ""}`}
          >
            Upload logo
          </span>
        ) : null}
        {hidden ? (
          <span
            aria-hidden="true"
            data-slot="tech-tile-hidden"
            className="text-caption leading-4 text-muted-foreground"
          >
            Hidden
          </span>
        ) : null}
      </button>
    </li>
  );
}
