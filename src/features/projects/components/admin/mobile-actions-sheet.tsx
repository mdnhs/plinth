// client: the project actions bottom sheet of the mobile list and its delete and discard confirms (PRJ-051)
"use client";

import { useState } from "react";
import { DiscardDraftDialog } from "@/features/admin-shell/client";
import { ActionsSheet, ActionsSheetItem } from "@/features/content-editor/client";
import { Sheet } from "@/shared/ui/sheet";
import {
  DeleteProjectDialog,
  canDiscardDraft,
  discardProjectDraft,
  isViewable,
  runProjectAction,
  type ProjectAction,
  type RowMenuProject,
} from "./row-menu";

/**
 * The mobile list's ⋯ sheet (PRJ-051, OD-144: the Experience sheet `108:5227` look): title = name, subtitle
 * `Host · Status` (the status alone without a live site); Edit, View on site (disabled for drafts and when the case
 * study is off), Duplicate, Move to drafts (hidden on drafts), Discard draft (published with a saved draft, its
 * confirm dialog; OD-125), separator, Delete (the confirm dialog). The rules and toasts are the desktop row menu's
 * (PRJ-032: `runProjectAction`, `discardProjectDraft`).
 */
export function MobileActionsSheet({
  project,
  host,
  open,
  onOpenChange,
  onDone,
  returnFocus,
}: {
  project: RowMenuProject | null;
  host: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: (action: ProjectAction) => void;
  /** The ⋯ button that opened the sheet: focus returns there on close. */
  returnFocus?: () => HTMLElement | null;
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [target, setTarget] = useState<RowMenuProject | null>(null);
  // A 409 toast's Reload refreshes the list, like any finished action.
  const reload = () => onDone("discard");
  const run = async (subject: RowMenuProject, action: Exclude<ProjectAction, "discard">) => {
    if (await runProjectAction(subject, action, reload)) onDone(action);
  };
  return (
    <>
      <Sheet open={open && project !== null} onOpenChange={onOpenChange}>
        {project ? (
          <ActionsSheet
            slotPrefix="project"
            returnFocus={returnFocus}
            title={project.name}
            subtitle={[host, project.status === "published" ? "Published" : "Draft"]
              .filter(Boolean)
              .join(" · ")}
          >
            <ActionsSheetItem icon="pencil-edit-02" href={`/admin/projects/${project.id}`}>
              Edit
            </ActionsSheetItem>
            <ActionsSheetItem
              icon="view"
              disabled={!isViewable(project)}
              onClick={() => window.open(`/projects/${project.liveSlug}`, "_blank", "noopener")}
            >
              View on site
            </ActionsSheetItem>
            <ActionsSheetItem icon="copy-01" onClick={() => void run(project, "duplicate")}>
              Duplicate
            </ActionsSheetItem>
            {project.status === "published" ? (
              <ActionsSheetItem icon="note-edit" onClick={() => void run(project, "unpublish")}>
                Move to drafts
              </ActionsSheetItem>
            ) : null}
            {canDiscardDraft(project) ? (
              <ActionsSheetItem
                icon="cancel-01"
                onClick={() => {
                  setTarget(project);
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
                setTarget(project);
                setConfirmOpen(true);
              }}
            >
              Delete
            </ActionsSheetItem>
          </ActionsSheet>
        ) : null}
      </Sheet>
      <DeleteProjectDialog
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
          void discardProjectDraft(target, reload).then((updated) => updated && onDone("discard"));
        }}
      />
    </>
  );
}
