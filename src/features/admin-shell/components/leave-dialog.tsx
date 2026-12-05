// client: subscribes to the unsaved-changes store and browser beforeunload event
"use client";

import { useEffect } from "react";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { selectDirtyTotal, useUnsavedChanges } from "../store/unsaved-changes";

/**
 * Unsaved-changes guard mounted once in the admin shell (ADM-037, ADM-038):
 * 1. Registers `beforeunload` only while at least one form is dirty.
 * 2. Renders the "Leave without saving?" dialog (Figma 100:5374) when `confirmLeave()` is pending.
 */
export function LeaveDialog() {
  const dirtyTotal = useUnsavedChanges(selectDirtyTotal);
  const leaveRequest = useUnsavedChanges((s) => s.leaveRequest);
  const resolveLeave = useUnsavedChanges((s) => s.resolveLeave);

  useEffect(() => {
    if (dirtyTotal <= 0) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirtyTotal]);

  const count = leaveRequest?.dirtyCount ?? 0;
  const fieldWord = count === 1 ? "field" : "fields";

  return (
    <Dialog
      open={leaveRequest !== null}
      onOpenChange={(open) => {
        if (!open) resolveLeave(false);
      }}
    >
      <DialogContent>
        <DialogHeader tone="warning" icon="alert-circle">
          <DialogTitle>Leave without saving?</DialogTitle>
          <DialogDescription>
            You changed {count} {fieldWord} on this {leaveRequest?.noun ?? "page"}. If you leave
            now, those changes are lost.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => resolveLeave(false)}>
            Keep editing
          </Button>
          <Button variant="destructive" onClick={() => resolveLeave(true)}>
            Discard changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
