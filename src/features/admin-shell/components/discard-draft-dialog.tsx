// client: Radix dialog with Cancel / Discard draft handlers (OD-125)
"use client";

import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";

/**
 * The destructive confirm before a saved draft of published content is thrown away (OD-125, not drawn in Figma):
 * the Dialog of the delete confirms (OD-113) with the owner-decided copy. The published content is untouched.
 */
export function DiscardDraftDialog({
  open,
  onOpenChange,
  onConfirm,
  withUnsavedEdits = false,
  onCloseAutoFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  /** The editor also has unsaved edits, which are lost as well. */
  withUnsavedEdits?: boolean;
  /** Opened from state (no trigger): the caller puts focus back where it belongs. */
  onCloseAutoFocus?: (event: Event) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader icon="delete-02">
          <DialogTitle>Discard the saved draft?</DialogTitle>
          <DialogDescription>
            The editor goes back to the published version
            {withUnsavedEdits ? " and your unsaved edits are lost" : ""}. The live site doesn&apos;t
            change. This can&apos;t be undone.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={onConfirm}>
            Discard draft
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
