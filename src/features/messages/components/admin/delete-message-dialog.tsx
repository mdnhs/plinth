// client: the confirm dialog's open state and the focus return to the delete button
"use client";

import { BottomSheet } from "@/shared/ui/bottom-sheet";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Sheet } from "@/shared/ui/sheet";

export type DeleteMessageDialogProps = {
  open: boolean;
  name: string;
  busy: boolean;
  disabled: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  /** Where the focus goes when the dialog closes without a delete (the delete button, MSG-056). */
  onCloseAutoFocus: (event: Event) => void;
  /** Below lg the confirm is a bottom sheet (MSG-066; undrawn, the shared Bottom Sheet look). */
  variant?: "dialog" | "sheet";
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
  variant = "dialog",
}: DeleteMessageDialogProps) {
  if (variant === "sheet") {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <BottomSheet
          title="Delete this message?"
          subtitle={
            <>
              The message from <bdi>{name}</bdi> will be permanently removed.
            </>
          }
          role="alertdialog"
          onCloseAutoFocus={onCloseAutoFocus}
          data-slot="delete-message-sheet"
        >
          <div className="flex flex-col gap-space-2 px-space-2 pt-space-2 pb-space-4">
            <Button
              variant="destructive"
              className="min-h-11 w-full"
              disabled={busy || disabled}
              onClick={onConfirm}
            >
              Delete message
            </Button>
            <Button
              variant="outline"
              className="min-h-11 w-full"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
          </div>
        </BottomSheet>
      </Sheet>
    );
  }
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
