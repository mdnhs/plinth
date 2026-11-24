// client: the static instance needs its frame element as the portal container; the live ones are interactive
"use client";

import { useState } from "react";
import { Button } from "@/shared/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/shared/ui/sheet";

const keepFocus = (e: Event) => e.preventDefault();

// Figma Overlay / Menu sheet 2025:1981 (390x844): the 312px right Sheet at (78, 0) over the scrim. Only the
// container is built here; its header (113 high), group label and nav (to y 473) and footer (139 high,
// from y 705) are Task 14's, so the static instance holds placeholders of those sizes, masked in the pixel
// comparison. The scrim is masked too (Figma's is unbound black at 45%, the code uses the `overlay` token;
// docs/figma-issues.md), so the comparison covers the sheet's own fill and its left border between the nav
// and the footer. The static instance is an open, non-modal Sheet (no scrim, no focus trap) portalled into
// the frame, docked inside it instead of the viewport, and it does not take focus on load.
export function SheetEntry() {
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  return (
    <div className="flex flex-col items-start gap-space-4">
      <div
        ref={setFrame}
        data-figma="sheet-right"
        className="relative h-[844px] w-[390px] bg-border [&_[data-slot=sheet-content]]:absolute [&_[data-slot=sheet-content]]:z-auto"
      >
        {frame ? (
          <Sheet open modal={false}>
            <SheetContent
              side="right"
              container={frame}
              aria-describedby={undefined}
              onOpenAutoFocus={keepFocus}
              onCloseAutoFocus={keepFocus}
            >
              <SheetTitle className="sr-only">Menu</SheetTitle>
              <div data-slot="sheet-placeholder" className="h-[113px] shrink-0" />
              <div data-slot="sheet-placeholder" className="h-[360px] shrink-0" />
              <div data-slot="sheet-spacer" className="flex-1" />
              <div data-slot="sheet-placeholder" className="h-[139px] shrink-0" />
            </SheetContent>
          </Sheet>
        ) : null}
      </div>
      <div data-figma="sheet-live" className="flex gap-space-4">
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="outline" leadingIcon="menu-01">
              Open menu sheet
            </Button>
          </SheetTrigger>
          <SheetContent side="right">
            <div className="flex flex-col gap-space-4 p-space-5">
              <SheetTitle>Menu</SheetTitle>
              <SheetDescription>
                Placeholder content: the menu is built in Task 14.
              </SheetDescription>
              <a href="#sheet" className="text-label-default text-foreground">
                Experience
              </a>
              <a href="#sheet" className="text-label-default text-foreground">
                Projects
              </a>
              <SheetClose asChild>
                <Button variant="outline">Close</Button>
              </SheetClose>
            </div>
          </SheetContent>
        </Sheet>
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="outline">Open bottom sheet</Button>
          </SheetTrigger>
          <SheetContent side="bottom">
            <SheetTitle>Bottom sheet</SheetTitle>
            <SheetDescription>
              The plain bottom side; BottomSheet adds the Figma parts.
            </SheetDescription>
            <SheetClose asChild>
              <Button variant="outline">Close</Button>
            </SheetClose>
          </SheetContent>
        </Sheet>
      </div>
    </div>
  );
}
