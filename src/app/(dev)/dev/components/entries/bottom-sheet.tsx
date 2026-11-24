// client: the static instance needs its frame element as the portal container; the live one is interactive
"use client";

import { useState } from "react";
import { BottomSheet, BottomSheetItem } from "@/shared/ui/bottom-sheet";
import { Button } from "@/shared/ui/button";
import { Sheet, SheetTrigger } from "@/shared/ui/sheet";

function Rows() {
  return (
    <>
      <BottomSheetItem icon="pencil-edit-02">Edit</BottomSheetItem>
      <BottomSheetItem icon="view">View on site</BottomSheetItem>
      <BottomSheetItem icon="copy-01">Duplicate</BottomSheetItem>
      <BottomSheetItem icon="delete-02" destructive>
        Delete
      </BottomSheetItem>
    </>
  );
}

const keepFocus = (e: Event) => e.preventDefault();

// Figma Bottom Sheet 116:809 (390x286), render 422x318: the sheet at (16, 20) on the canvas grey (`border`)
// with its Shadow/top bleed. The static instance is an open, non-modal Sheet (Radix renders no scrim and no
// focus trap then) portalled into the frame; the frame swaps its fixed bottom docking for the Figma
// position and does not let it take focus on load. Figma rounds the text boxes to whole pixels (title 144,
// subtitle 132), so the frame pins them for the pixel comparison. The live instance below is the real modal.
export function BottomSheetEntry() {
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  return (
    <div className="flex flex-col items-start gap-space-4">
      <div
        ref={setFrame}
        data-figma="bottom-sheet"
        className="relative h-[318px] w-[422px] bg-border [&_[data-slot=sheet-content]]:absolute [&_[data-slot=sheet-content]]:inset-auto [&_[data-slot=sheet-content]]:top-[20px] [&_[data-slot=sheet-content]]:left-[16px] [&_[data-slot=sheet-content]]:z-auto [&_[data-slot=sheet-content]]:w-[390px] [&_[data-slot=sheet-description]]:min-w-[132px] [&_[data-slot=sheet-title]]:min-w-[144px]"
      >
        {frame ? (
          <Sheet open modal={false}>
            <BottomSheet
              title="Software Engineer"
              subtitle="Kestrel Labs · Published"
              container={frame}
              onOpenAutoFocus={keepFocus}
              onCloseAutoFocus={keepFocus}
            >
              <Rows />
            </BottomSheet>
          </Sheet>
        ) : null}
      </div>
      <div data-figma="bottom-sheet-live" className="flex">
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="outline" leadingIcon="more-horizontal">
              Row actions (sheet)
            </Button>
          </SheetTrigger>
          <BottomSheet title="Software Engineer" subtitle="Kestrel Labs · Published">
            <Rows />
          </BottomSheet>
        </Sheet>
      </div>
    </div>
  );
}
