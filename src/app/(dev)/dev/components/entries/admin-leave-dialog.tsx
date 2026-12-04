// client: static instance portals into the gallery frame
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
} from "@/shared/ui/dialog";

const keepFocus = (e: Event) => e.preventDefault();

export function AdminLeaveDialogEntry() {
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  return (
    <div
      ref={setFrame}
      data-figma="admin-leave-dialog"
      className="flex h-[256px] w-[512px] max-w-full items-start overflow-x-auto bg-border pt-[12px] pl-[36px] [&_[data-slot=dialog-content]]:relative [&_[data-slot=dialog-content]]:top-auto [&_[data-slot=dialog-content]]:left-auto [&_[data-slot=dialog-content]]:z-auto [&_[data-slot=dialog-content]]:translate-x-0 [&_[data-slot=dialog-content]]:translate-y-0 [&_[data-variant=destructive]]:min-w-[134px] [&_[data-variant=outline]]:min-w-[110px]"
    >
      {frame ? (
        <Dialog open modal={false}>
          <DialogContent
            container={frame}
            onOpenAutoFocus={keepFocus}
            onCloseAutoFocus={keepFocus}
          >
            <DialogHeader tone="warning" icon="alert-circle">
              <DialogTitle>Leave without saving?</DialogTitle>
              <DialogDescription>
                You changed 3 fields on this role. If you leave now, those changes are lost.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline">Keep editing</Button>
              </DialogClose>
              <DialogClose asChild>
                <Button variant="destructive">Discard changes</Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}

