// client: Radix confirm dialog with Cancel / Remove token handlers (GHB-043)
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
 * The destructive confirm before the saved GitHub token is deleted (GHB-043, not drawn: the Dialog of the delete
 * confirms, OD-113, with the spec's copy). The snapshot stays, so the public heatmap keeps the last synced data.
 */
export function RemoveTokenDialog({
  open,
  onOpenChange,
  onConfirm,
  busy,
  onCloseAutoFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  busy: boolean;
  /** After a confirmed removal the trigger is gone: the caller moves focus to the token input. */
  onCloseAutoFocus?: (event: Event) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader icon="delete-02">
          <DialogTitle>Remove the GitHub token?</DialogTitle>
          <DialogDescription>The heatmap keeps the last synced data.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="destructive" disabled={busy} onClick={onConfirm}>
            {busy ? "Removing…" : "Remove token"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
