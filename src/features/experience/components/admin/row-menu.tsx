// client: Radix dropdown and the delete confirm dialog for one role (EXP-031, OD-111)
"use client";

import { useState } from "react";
import { DiscardDraftDialog, adminFetch, showApiErrorToast } from "@/features/admin-shell/client";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import { Icon } from "@/shared/ui/icon/icon";
import { toast } from "@/shared/ui/toast";
import type { AdminExperience, ExperienceStatus } from "../../schemas/experience";

export type RowMenuRole = {
  id: string;
  slug: string;
  role: string;
  company: string;
  status: ExperienceStatus;
  version: number;
  showDetailsLink: boolean;
  /** A saved, unpublished draft exists (Discard draft is offered for published roles only, OD-125). */
  hasDraft?: boolean;
};

export type RoleAction = "duplicate" | "unpublish" | "delete" | "discard";

/** Discard draft is offered only when a published role has a saved draft (EXP-044, OD-125). */
export function canDiscardDraft(role: Pick<RowMenuRole, "status" | "hasDraft">): boolean {
  return role.status === "published" && role.hasDraft === true;
}

/**
 * Discards the saved draft with the role's version (EXP-005, EXP-044, OD-125); the published content is untouched.
 * Returns the role as the server now has it, or null after the error toast (409 offers `onReload`).
 */
export async function discardRoleDraft(
  role: Pick<RowMenuRole, "id" | "version">,
  onReload: () => void,
): Promise<AdminExperience | null> {
  const res = await adminFetch<AdminExperience>(`/api/admin/experience/${role.id}/discard`, {
    method: "POST",
    json: { version: role.version },
  });
  if (!res.ok) {
    showApiErrorToast(res, { subject: "This role", onReload });
    return null;
  }
  toast({
    type: "success",
    title: "Draft discarded",
    description: "The editor shows the published version again.",
  });
  return res.data;
}

/** Runs a row action against the API with the success or error toast (EXP-031). */
export async function runRoleAction(role: RowMenuRole, action: RoleAction): Promise<boolean> {
  const base = `/api/admin/experience/${role.id}`;
  const res =
    action === "duplicate"
      ? await adminFetch(`${base}/duplicate`, { method: "POST" })
      : action === "unpublish"
        ? await adminFetch(`${base}/unpublish`, { method: "POST", json: { version: role.version } })
        : await adminFetch(base, { method: "DELETE", json: { version: role.version } });
  if (!res.ok) {
    showApiErrorToast(res, { subject: "This role" });
    return false;
  }
  const title =
    action === "duplicate"
      ? "Role duplicated"
      : action === "unpublish"
        ? "Moved to drafts"
        : "Role deleted";
  const description =
    action === "duplicate"
      ? "The copy is a draft below the original."
      : action === "unpublish"
        ? "It no longer appears on the site."
        : undefined;
  toast({ type: "success", title, description });
  return true;
}

/** The destructive confirm of OD-113. */
export function DeleteRoleDialog({
  open,
  onOpenChange,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader icon="delete-02">
          <DialogTitle>Delete this role?</DialogTitle>
          <DialogDescription>
            It is removed from the site and the admin. This can&apos;t be undone.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={onConfirm}>
            Delete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * The ⋯ menu (Figma `116:5653`): Edit, View on site (disabled for drafts and when the detail page is off, OD-110),
 * Duplicate, Move to drafts (hidden on drafts, OD-103), Discard draft (published roles with a saved draft, OD-125),
 * separator, Delete. `withEdit` is false on the edit page (OD-111).
 */
export function RowMenu({
  role,
  onEdit,
  onDone,
  onReload,
  unsavedEdits = false,
  withEdit = true,
  triggerClassName,
}: {
  role: RowMenuRole;
  onEdit?: () => void;
  /** After a successful action (the caller refreshes or navigates); a discard passes the role it returned. */
  onDone: (action: RoleAction, updated?: AdminExperience) => void;
  /** The Reload of a 409 toast; defaults to `onDone("discard")` (a list reloads either way). */
  onReload?: () => void;
  /** The editor has unsaved edits (the Discard draft confirm says they are lost too). */
  unsavedEdits?: boolean;
  withEdit?: boolean;
  triggerClassName?: string;
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const discard = async () => {
    setDiscardOpen(false);
    const updated = await discardRoleDraft(role, onReload ?? (() => onDone("discard")));
    if (updated) onDone("discard", updated);
  };
  const live = role.status === "published" && role.showDetailsLink;
  const run = async (action: RoleAction) => {
    if (await runRoleAction(role, action)) onDone(action);
  };
  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`More actions for ${role.role || "this role"}`}
            data-slot="row-menu-trigger"
            className={[
              "inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md border border-input bg-background text-foreground outline-none hover:bg-accent active:bg-border focus-visible:ring-focus",
              triggerClassName,
            ]
              .filter(Boolean)
              .join(" ")}
          >
            <Icon name="more-horizontal" size={22} />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" data-slot="row-menu">
          {withEdit ? (
            <DropdownMenuItem icon="pencil-edit-02" onSelect={onEdit}>
              Edit
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem
            icon="view"
            disabled={!live}
            onSelect={() => window.open(`/experience/${role.slug}`, "_blank", "noopener")}
          >
            View on site
          </DropdownMenuItem>
          <DropdownMenuItem icon="copy-01" onSelect={() => void run("duplicate")}>
            Duplicate
          </DropdownMenuItem>
          {role.status === "published" ? (
            <DropdownMenuItem icon="note-edit" onSelect={() => void run("unpublish")}>
              Move to drafts
            </DropdownMenuItem>
          ) : null}
          {canDiscardDraft(role) ? (
            <DropdownMenuItem icon="cancel-01" onSelect={() => setDiscardOpen(true)}>
              Discard draft
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem icon="delete-02" destructive onSelect={() => setConfirmOpen(true)}>
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <DeleteRoleDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        onConfirm={() => {
          setConfirmOpen(false);
          void run("delete");
        }}
      />
      <DiscardDraftDialog
        open={discardOpen}
        onOpenChange={setDiscardOpen}
        withUnsavedEdits={unsavedEdits}
        onConfirm={() => void discard()}
      />
    </>
  );
}
