// client: the static instance needs its frame element as the portal container; the live one is interactive
"use client";

import { useState } from "react";
import { IconButton } from "@/shared/ui/icon-button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/shared/ui/tooltip";

// Figma Tooltip 116:805 (82x33) on the canvas grey (`border`): the bubble at (0, 0) and the arrow box at
// (36, 28). The static instance is an open Tooltip portalled into the frame; the frame takes it out of the
// Radix popper positioning (fixed + transform), makes the bubble the arrow's containing block, puts the
// arrow at the Figma x (Radix aims it at its trigger, which sits elsewhere here) and pins the bubble to
// Figma's whole-pixel width (label 62 against Chrome's fractional width, Task 7 rule).
export function TooltipEntry() {
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  return (
    <div className="flex flex-col items-start gap-space-4">
      {/* Its own provider: an open tooltip makes the next one in the same provider open without delay. */}
      <TooltipProvider>
        {frame ? (
          <Tooltip open>
            <TooltipTrigger asChild>
              <IconButton icon="mail-01" size="sm" label="Static tooltip example" />
            </TooltipTrigger>
            <TooltipContent container={frame}>Copy email</TooltipContent>
          </Tooltip>
        ) : null}
      </TooltipProvider>
      <div
        ref={setFrame}
        data-figma="tooltip"
        className="flex h-[33px] w-[82px] items-start bg-border [&_[data-radix-popper-content-wrapper]]:static! [&_[data-radix-popper-content-wrapper]]:transform-none! [&_[data-slot=tooltip-content]]:relative [&_[data-slot=tooltip-content]]:min-w-[82px] [&_span:has(>[data-slot=tooltip-arrow])]:left-[36px]! [&_span:has(>[data-slot=tooltip-arrow])]:visible!"
      />
      <TooltipProvider>
        <div data-figma="tooltip-live" className="flex gap-space-4">
          <Tooltip>
            <TooltipTrigger asChild>
              <IconButton icon="copy-01" size="md" label="Copy email" />
            </TooltipTrigger>
            <TooltipContent>Copy email</TooltipContent>
          </Tooltip>
          <button type="button" className="text-label-small text-foreground">
            Next control
          </button>
        </div>
      </TooltipProvider>
    </div>
  );
}
