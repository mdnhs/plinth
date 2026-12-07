// client: Radix Dialog keeps open state, focus trap and scroll lock in the browser
"use client";

import type { ComponentProps } from "react";
import { Dialog as SheetPrimitive } from "radix-ui";

/*
 * Sheet: a Radix Dialog docked to an edge, with the `overlay` scrim at 45% layer opacity (the Dialog
 * decision, docs/figma-issues.md: Figma's scrim is unbound #000 at 45%).
 * - side "right": the container of Figma Overlay / Menu sheet 2025:1981 (page 07 Mobile 390), "Sheet
 *   (side=right)" 2025:1983: 312 wide, full height, `background`, a 1px `border` on the left edge only,
 *   Shadow/sheet, square corners, no padding (the header, nav and footer inside carry their own), clipped.
 *   The menu content is Task 14's.
 * - side "bottom": the container of Figma Bottom Sheet 116:809 (390 wide on a 390 screen): full width,
 *   `background`, radius 3xl (28) on the top corners, Shadow/top, padding 8 top, 12 sides, 34 bottom (the
 *   home-indicator area; no spacing token). Forced colors drop the shadow, so the bottom side gets a 1px
 *   CanvasText top edge there, taken out of the top padding (8 -> 7) so nothing moves. BottomSheet (src/shared/ui/bottom-sheet) adds its grabber and title.
 * - side "panel": the side-panel editor of Figma `Sheet / Edit education` 97:3186: 480 wide, full height, docked
 *   right from lg up, `background`, Shadow/sheet, no edge stroke (none drawn). Below lg it is the full-height bottom
 *   sheet of the admin mobile editor (EDU-051, OD-166, OD-172): 12px below the top of the screen (a strip of scrim
 *   shows), radius 3xl on the top corners and Shadow/top as the bottom side, and its bottom edge rides on
 *   `--sheet-keyboard-inset` (set by the editor while the on-screen keyboard is open). The header, body and footer
 *   inside carry their own padding.
 * Figma has no motion for any of them, so nothing slides. Radix gives the modal behaviour: focus moves in and is
 * trapped, Escape and the scrim close it, focus returns to the trigger, page scroll is locked. The content
 * is portalled to <body>, under <html>, so it takes the theme classes there.
 */

export const Sheet = SheetPrimitive.Root;
export const SheetTrigger = SheetPrimitive.Trigger;
export const SheetClose = SheetPrimitive.Close;

const sides = {
  right:
    "inset-y-0 right-0 h-full w-[312px] max-w-full overflow-hidden border-l border-border shadow-sheet",
  panel:
    "inset-x-0 top-space-3 bottom-[var(--sheet-keyboard-inset,0px)] w-full overflow-hidden rounded-t-3xl shadow-top lg:inset-y-0 lg:left-auto lg:h-dvh lg:w-[480px] lg:rounded-none lg:shadow-sheet",
  bottom:
    "inset-x-0 bottom-0 max-h-dvh overflow-y-auto rounded-t-3xl px-space-3 pt-space-2 pb-[34px] shadow-top forced-colors:border-t forced-colors:border-[CanvasText] forced-colors:pt-[7px]",
} as const;

type SheetContentProps = ComponentProps<typeof SheetPrimitive.Content> & {
  side: keyof typeof sides;
  /** Portal target (default: document.body). */
  container?: HTMLElement | null;
  /**
   * A press on the scrim, handled directly: Radix's outside-press detection can miss it after a nested dialog (the
   * leave dialog) opened and closed over the sheet. Only a primary mouse or pen press counts at once; a touch counts
   * on its click (a touch that scrolls makes none); a right or middle click never does.
   */
  onOverlayPointerDown?: () => void;
};

export function SheetContent({
  side,
  container,
  className,
  children,
  onOverlayPointerDown,
  ...props
}: SheetContentProps) {
  return (
    <SheetPrimitive.Portal container={container}>
      <SheetPrimitive.Overlay
        data-slot="sheet-overlay"
        onPointerDown={(event) => {
          if (event.button === 0 && event.pointerType !== "touch") onOverlayPointerDown?.();
        }}
        onClick={(event) => {
          // A touch tap ends in a click (pointerType is on the PointerEvent click in Chrome).
          if ((event.nativeEvent as PointerEvent).pointerType === "touch") onOverlayPointerDown?.();
        }}
        className="fixed inset-0 z-50 bg-overlay opacity-45"
      />
      <SheetPrimitive.Content
        data-slot="sheet-content"
        data-side={side}
        className={["fixed z-50 flex flex-col bg-background outline-none", sides[side], className]
          .filter(Boolean)
          .join(" ")}
        {...props}
      >
        {children}
      </SheetPrimitive.Content>
    </SheetPrimitive.Portal>
  );
}

/** Heading/H4 `foreground` (the Bottom Sheet title and the menu sheet name), Figma's 19px line box. */
export function SheetTitle({ className, ...props }: ComponentProps<typeof SheetPrimitive.Title>) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={["text-heading-h4 leading-[19px] text-foreground", className]
        .filter(Boolean)
        .join(" ")}
      {...props}
    />
  );
}

/** Caption `muted-foreground` (the Bottom Sheet subtitle), Figma's 16px line box. */
export function SheetDescription({
  className,
  ...props
}: ComponentProps<typeof SheetPrimitive.Description>) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={["text-caption leading-4 text-muted-foreground", className]
        .filter(Boolean)
        .join(" ")}
      {...props}
    />
  );
}
