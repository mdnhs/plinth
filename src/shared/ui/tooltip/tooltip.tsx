// client: Radix Tooltip opens on hover and focus and positions itself in the browser
"use client";

import type { ComponentProps } from "react";
import { Tooltip as TooltipPrimitive } from "radix-ui";

/*
 * Figma Tooltip 116:805 (82x33): a Bubble (82x28) filled `primary`, radius sm (6), padding 6/10
 * (space-1-5 / space-2-5), label Caption (12 Medium) in `primary-foreground` (a 16px line box in Figma,
 * Chrome's `normal` is 16.39, so it is pinned), and a downward Arrow: a 3-sided regular polygon in a 10x5
 * box, centred below the bubble. Figma's polygon is 8.66 wide and 3.75 high, so its flat side sits 1.25px
 * below the bubble (a thin gap, kept as drawn; docs/figma-issues.md). No shadow, no border.
 * Description: "Names icon-only buttons on hover/focus. One short phrase, no punctuation." Figma gives no
 * delay, so the Radix defaults apply (700ms on hover, 300ms skip between tooltips, immediate on focus).
 * Radix gives the behaviour: opens on hover and keyboard focus, closes on Escape, blur and pointer leave,
 * stays open while the pointer moves onto the bubble (hoverable), and describes the trigger
 * (aria-describedby to its role="tooltip" text). Mount one TooltipProvider above the tooltips (it shares the
 * delay between them); Radix throws without one.
 */

export const TooltipProvider = TooltipPrimitive.Provider;
export const Tooltip = TooltipPrimitive.Root;
export const TooltipTrigger = TooltipPrimitive.Trigger;

type TooltipContentProps = ComponentProps<typeof TooltipPrimitive.Content> & {
  /** Portal target (default: document.body). */
  container?: HTMLElement | null;
};

export function TooltipContent({
  container,
  className,
  sideOffset = 4,
  children,
  ...props
}: TooltipContentProps) {
  return (
    <TooltipPrimitive.Portal container={container}>
      <TooltipPrimitive.Content
        data-slot="tooltip-content"
        sideOffset={sideOffset}
        className={[
          "z-50 rounded-sm bg-primary px-space-2-5 py-space-1-5 text-caption leading-4 whitespace-nowrap text-primary-foreground",
          className,
        ]
          .filter(Boolean)
          .join(" ")}
        {...props}
      >
        {children}
        <TooltipPrimitive.Arrow asChild width={10} height={5}>
          <svg
            data-slot="tooltip-arrow"
            width="10"
            height="5"
            viewBox="0 0 10 5"
            aria-hidden="true"
            className="block fill-primary"
          >
            <path d="M0.669873 1.25H9.330127L5 5Z" />
          </svg>
        </TooltipPrimitive.Arrow>
      </TooltipPrimitive.Content>
    </TooltipPrimitive.Portal>
  );
}
