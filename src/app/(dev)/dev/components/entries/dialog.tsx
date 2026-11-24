// client: the static instance needs its frame element as the portal container; the live one is interactive
"use client";

import { useState } from "react";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/shared/ui/dialog";

const title = "Delete this message?";
const body = "The message from Sample sender A will be permanently removed. This can’t be undone.";

function Body() {
  return (
    <>
      <DialogHeader icon="delete-02">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{body}</DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="outline">Cancel</Button>
        </DialogClose>
        <DialogClose asChild>
          <Button variant="destructive">Delete message</Button>
        </DialogClose>
      </DialogFooter>
    </>
  );
}

const keepFocus = (e: Event) => e.preventDefault();

// Figma Dialog 87:873 (440x184), render 512x256: the dialog at (36, 12) on the canvas grey (`border`) with its
// Shadow/lg bleed and no scrim. The static instance is an open, non-modal Dialog (Radix renders no overlay
// and no focus trap then) portalled into the frame and taken out of fixed positioning by the frame, and it
// does not take focus on load. Figma rounds the button label boxes up to whole pixels (Cancel 77, Delete
// message 131), so the frame pins the button widths (Task 7 rule). The live instance below is the real modal.
export function DialogEntry() {
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  return (
    <div className="flex flex-col items-start gap-space-4">
      <div
        ref={setFrame}
        data-figma="dialog"
        className="flex h-[256px] w-[512px] items-start bg-border pt-[12px] pl-[36px] [&_[data-slot=dialog-content]]:relative [&_[data-slot=dialog-content]]:top-auto [&_[data-slot=dialog-content]]:left-auto [&_[data-slot=dialog-content]]:z-auto [&_[data-slot=dialog-content]]:translate-x-0 [&_[data-slot=dialog-content]]:translate-y-0 [&_[data-variant=destructive]]:min-w-[131px] [&_[data-variant=outline]]:min-w-[77px]"
      >
        {frame ? (
          <Dialog open modal={false}>
            <DialogContent
              container={frame}
              onOpenAutoFocus={keepFocus}
              onCloseAutoFocus={keepFocus}
            >
              <Body />
            </DialogContent>
          </Dialog>
        ) : null}
      </div>
      <div data-figma="dialog-live" className="flex">
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="destructive" leadingIcon="delete-02">
              Delete message…
            </Button>
          </DialogTrigger>
          <DialogContent>
            <Body />
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
