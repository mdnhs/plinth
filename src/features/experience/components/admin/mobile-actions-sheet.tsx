// client: the role actions bottom sheet of the mobile list and its delete confirm (EXP-051)
"use client";

import { useState } from "react";
import { DiscardDraftDialog } from "@/features/admin-shell/client";
import { ActionsSheet, ActionsSheetItem } from "@/features/content-editor/client";
import { Sheet } from "@/shared/ui/sheet";
import {
  DeleteRoleDialog,
  canDiscardDraft,
  discardRoleDraft,
  runRoleAction,
  type RoleAction,
  type RowMenuRole,
} from "./row-menu";

/**
 * The mobile list's ⋯ sheet (EXP-051): title = role, subtitle `Company · Status`; Edit, View on site (disabled for
 * drafts and when the detail page is off, OD-110), Duplicate, Move to drafts (hidden on drafts, OD-103), Discard draft
 * (published roles with a saved draft, its confirm dialog; EXP-054, OD-125), separator, Delete (the OD-113 confirm
 * dialog). The rules and toasts are the desktop row menu's (`runRoleAction`, `discardRoleDraft`).
 */
export function MobileActionsSheet({
  role,
  open,
  onOpenChange,
  onDone,
  returnFocus,
}: {
  role: RowMenuRole | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: (action: RoleAction) => void;
  /** The ⋯ button that opened the sheet: focus returns there on close. */
  returnFocus?: () => HTMLElement | null;
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [target, setTarget] = useState<RowMenuRole | null>(null);
  const run = async (subject: RowMenuRole, action: RoleAction) => {
    if (await runRoleAction(subject, action)) onDone(action);
  };
  const live = role?.status === "published" && role.showDetailsLink;
  return (
    <>
      <Sheet open={open && role !== null} onOpenChange={onOpenChange}>
        {role ? (
          <ActionsSheet
            slotPrefix="experience"
            returnFocus={returnFocus}
            title={role.role || "Untitled role"}
            subtitle={[role.company, role.status === "published" ? "Published" : "Draft"]
              .filter(Boolean)
              .join(" · ")}
          >
            <ActionsSheetItem icon="pencil-edit-02" href={`/admin/experience/${role.id}`}>
              Edit
            </ActionsSheetItem>
            <ActionsSheetItem
              icon="view"
              disabled={!live}
              onClick={() => window.open(`/experience/${role.slug}`, "_blank", "noopener")}
            >
              View on site
            </ActionsSheetItem>
            <ActionsSheetItem icon="copy-01" onClick={() => void run(role, "duplicate")}>
              Duplicate
            </ActionsSheetItem>
            {role.status === "published" ? (
              <ActionsSheetItem icon="note-edit" onClick={() => void run(role, "unpublish")}>
                Move to drafts
              </ActionsSheetItem>
            ) : null}
            {canDiscardDraft(role) ? (
              <ActionsSheetItem
                icon="cancel-01"
                onClick={() => {
                  setTarget(role);
                  setDiscardOpen(true);
                }}
              >
                Discard draft
              </ActionsSheetItem>
            ) : null}
            <ActionsSheetItem
              icon="delete-02"
              destructive
              separated
              onClick={() => {
                setTarget(role);
                setConfirmOpen(true);
              }}
            >
              Delete
            </ActionsSheetItem>
          </ActionsSheet>
        ) : null}
      </Sheet>
      <DeleteRoleDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        onConfirm={() => {
          setConfirmOpen(false);
          if (target) void run(target, "delete");
        }}
      />
      <DiscardDraftDialog
        open={discardOpen}
        onOpenChange={setDiscardOpen}
        onConfirm={() => {
          setDiscardOpen(false);
          if (!target) return;
          void discardRoleDraft(target, () => onDone("discard")).then(
            (updated) => updated && onDone("discard"),
          );
        }}
      />
    </>
  );
}
