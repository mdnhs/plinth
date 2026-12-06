// client: Radix dropdown, the delete confirm and the discard draft dialog for one project (PRJ-032, OD-125)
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
import type { AdminProject, ProjectStatus } from "../../schemas/project";

export type RowMenuProject = {
  id: string;
  name: string;
  status: ProjectStatus;
  version: number;
  /** The live slug and case study switch (View on site follows the published columns). */
  liveSlug: string;
  showCaseStudy: boolean;
  /** A saved, unpublished draft exists (Discard draft is offered for published projects only, OD-125). */
  hasDraft: boolean;
};

export type ProjectAction = "duplicate" | "unpublish" | "delete" | "discard";

/** Discard draft is offered only when a published project has a saved draft (PRJ-032, OD-125). */
export function canDiscardDraft(project: Pick<RowMenuProject, "status" | "hasDraft">): boolean {
  return project.status === "published" && project.hasDraft;
}

/** View on site: a published project whose case study page is on (PRJ-032, PRJ-069). */
export function isViewable(project: Pick<RowMenuProject, "status" | "showCaseStudy">): boolean {
  return project.status === "published" && project.showCaseStudy;
}

/**
 * Discards the saved draft with the project's version (PRJ-005, OD-125); the live content is untouched. Returns the
 * project as the server now has it, or null after the error toast (409 offers `onReload`).
 */
export async function discardProjectDraft(
  project: Pick<RowMenuProject, "id" | "version">,
  onReload: () => void,
): Promise<AdminProject | null> {
  const res = await adminFetch<AdminProject>(`/api/admin/projects/${project.id}/discard`, {
    method: "POST",
    json: { version: project.version },
  });
  if (!res.ok) {
    showApiErrorToast(res, { subject: "This project", onReload });
    return null;
  }
  toast({
    type: "success",
    title: "Draft discarded",
    description: "The editor shows the published version again.",
  });
  return res.data;
}

/** Runs a row action against the API with the success or error toast (PRJ-032). */
export async function runProjectAction(
  project: RowMenuProject,
  action: Exclude<ProjectAction, "discard">,
  onReload?: () => void,
): Promise<boolean> {
  const base = `/api/admin/projects/${project.id}`;
  const res =
    action === "duplicate"
      ? await adminFetch(`${base}/duplicate`, { method: "POST" })
      : action === "unpublish"
        ? await adminFetch(`${base}/unpublish`, {
            method: "POST",
            json: { version: project.version },
          })
        : await adminFetch(base, { method: "DELETE", json: { version: project.version } });
  if (!res.ok) {
    showApiErrorToast(res, { subject: "This project", onReload });
    return false;
  }
  const copy = {
    duplicate: {
      title: "Project duplicated",
      description: "The copy is a draft below the original.",
    },
    unpublish: { title: "Moved to drafts", description: "It no longer appears on the site." },
    delete: { title: "Project deleted", description: undefined },
  }[action];
  toast({ type: "success", ...copy });
  return true;
}

/** The destructive confirm of one project or of a bulk selection (PRJ-033, PRJ-042, OD-145). */
export function DeleteProjectDialog({
  open,
  onOpenChange,
  onConfirm,
  count = 1,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  /** More than one: the bulk title "Delete N projects?". */
  count?: number;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader icon="delete-02">
          <DialogTitle>
            {count > 1 ? `Delete ${count} projects?` : "Delete this project?"}
          </DialogTitle>
          <DialogDescription>
            {count > 1 ? "They are" : "It is"} removed from the site and the admin. This can&apos;t
            be undone.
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

const TRIGGER = {
  outline:
    "inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md border border-input bg-background text-foreground outline-none hover:bg-accent active:bg-border focus-visible:ring-focus",
  // 40px as drawn; the 2px `after` ring makes the hit area 44px.
  round:
    "relative inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-foreground outline-none after:absolute after:-inset-0.5 hover:bg-accent active:bg-border focus-visible:ring-focus",
} as const;

/**
 * The ⋯ menu (PRJ-032, `116:5653` look): Edit, View on site (disabled for drafts and when the case study is off),
 * Duplicate, Move to drafts (hidden on drafts), Discard draft (published with a saved draft), separator, Delete.
 * `withEdit` is false on the edit page.
 */
export function RowMenu({
  project,
  onEdit,
  onDone,
  onReload,
  unsavedEdits = false,
  withEdit = true,
  trigger = "outline",
}: {
  project: RowMenuProject;
  onEdit?: () => void;
  /** After a successful action; a discard passes the project it returned. */
  onDone: (action: ProjectAction, updated?: AdminProject) => void;
  /** The Reload of a 409 toast (defaults to `onDone("discard")`, which reloads a list). */
  onReload?: () => void;
  unsavedEdits?: boolean;
  withEdit?: boolean;
  /** `outline`: the 44px outline button of the table (`94:2216`); `round`: the grid card's 40px ⋯ (`109:5125`). */
  trigger?: "outline" | "round";
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const reload = onReload ?? (() => onDone("discard"));
  const discard = async () => {
    setDiscardOpen(false);
    const updated = await discardProjectDraft(project, reload);
    if (updated) onDone("discard", updated);
  };
  const run = async (action: Exclude<ProjectAction, "discard">) => {
    if (await runProjectAction(project, action, reload)) onDone(action);
  };
  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`More actions for ${project.name || "this project"}`}
            data-slot="row-menu-trigger"
            className={TRIGGER[trigger]}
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
            disabled={!isViewable(project)}
            onSelect={() => window.open(`/projects/${project.liveSlug}`, "_blank", "noopener")}
          >
            View on site
          </DropdownMenuItem>
          <DropdownMenuItem icon="copy-01" onSelect={() => void run("duplicate")}>
            Duplicate
          </DropdownMenuItem>
          {project.status === "published" ? (
            <DropdownMenuItem icon="note-edit" onSelect={() => void run("unpublish")}>
              Move to drafts
            </DropdownMenuItem>
          ) : null}
          {canDiscardDraft(project) ? (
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
      <DeleteProjectDialog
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
