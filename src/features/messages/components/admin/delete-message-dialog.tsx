// client: the confirm dialog's open state and the focus return to the delete button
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

export type DeleteMessageDialogProps = {
  open: boolean;
  name: string;
  busy: boolean;
  disabled: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  /** Where the focus goes when the dialog closes without a delete (the delete button, MSG-056). */
  onCloseAutoFocus: (event: Event) => void;
};

/**
 * Delete confirm (MSG-056, Figma Dialog `100:4871` on the shared Dialog `87:873`): a labelled `alertdialog`
 * (MSG-096) "Delete this message?" / "The message from <Name> will be permanently removed." (OD-248: the toast's
 * Undo replaces "This can’t be undone."), Cancel / "Delete message".
 */
export function DeleteMessageDialog({
  open,
  name,
  busy,
  disabled,
  onOpenChange,
  onConfirm,
  onCloseAutoFocus,
}: DeleteMessageDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent role="alertdialog" onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader icon="delete-02">
          <DialogTitle>Delete this message?</DialogTitle>
          <DialogDescription>
            {/* OD-248: the toast's Undo replaces "This can’t be undone."; the name is isolated (MSG-090). */}
            The message from <bdi>{name}</bdi> will be permanently removed.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="destructive" disabled={busy || disabled} onClick={onConfirm}>
            Delete message
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
