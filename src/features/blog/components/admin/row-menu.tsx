// client: Radix dropdown, the delete confirm and the discard draft dialog for one post (BLG-033, BLG-046, OD-125)
"use client";

import { useState } from "react";
import { DiscardDraftDialog, adminFetch, showApiErrorToast } from "@/features/admin-shell/client";
import type { BlogPostStatus } from "@/server/db/schema";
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
import type { AdminPost } from "../../schemas/post";

export type RowMenuPost = {
  id: string;
  title: string;
  status: BlogPostStatus;
  version: number;
  /** The live slug (View on site and Copy link). */
  slug: string;
  hasDraft: boolean;
};

export type PostAction =
  "duplicate" | "unschedule" | "unpublish" | "discard" | "delete" | "copy" | "view";

/** Public posts only: View on site and Copy link (BLG-033). */
export const isPublicPost = (post: Pick<RowMenuPost, "status">) => post.status === "published";

/** Discard draft: a published or scheduled post with a saved draft (BLG-033, OD-125). */
export const canDiscard = (post: Pick<RowMenuPost, "status" | "hasDraft">) =>
  post.status !== "draft" && post.hasDraft;

const SUCCESS: Record<Exclude<PostAction, "copy" | "view">, string> = {
  duplicate: "Post duplicated",
  unschedule: "Post unscheduled",
  unpublish: "Moved to drafts",
  discard: "Draft discarded",
  delete: "Post deleted",
};

/**
 * Runs a post action with its success or error toast (BLG-033). A 409 goes to `onConflict` when given (the editor
 * shows its conflict alert and keeps the owner's text, BLG-046), else it toasts with Reload and reloads (the list).
 * Returns the post the server answered (null for delete), or `false` after a failure.
 */
export async function runPostAction(
  post: RowMenuPost,
  action: Exclude<PostAction, "copy" | "view">,
  handlers: { onReload: () => void; onConflict?: () => void },
): Promise<AdminPost | null | false> {
  const base = `/api/admin/blog/${post.id}`;
  const json = { version: post.version };
  const res =
    action === "delete"
      ? await adminFetch<{ ok: true }>(base, { method: "DELETE", json })
      : await adminFetch<{ post: AdminPost }>(`${base}/${action}`, { method: "POST", json });
  if (!res.ok) {
    if (res.kind === "version_conflict" && handlers.onConflict) {
      handlers.onConflict();
      return false;
    }
    showApiErrorToast(res, { subject: "This post", onReload: handlers.onReload });
    if (res.kind === "version_conflict") handlers.onReload();
    return false;
  }
  toast({ type: "success", title: SUCCESS[action] });
  return action === "delete" ? null : (res.data as { post: AdminPost }).post;
}

/** The canonical public URL of a post. */
export const postUrl = (slug: string) =>
  `${typeof window === "undefined" ? "" : window.location.origin}/blog/${slug}`;

/** Copy link (BLG-033): the canonical URL to the clipboard, or the URL in the error toast when refused. */
export async function copyPostLink(slug: string) {
  try {
    await navigator.clipboard.writeText(postUrl(slug));
    toast({ type: "success", title: "Link copied" });
  } catch {
    toast({ type: "error", title: "Couldn't copy the link", description: postUrl(slug) });
  }
}

/** The delete confirm (BLG-033, OD-113). */
export function DeletePostDialog({
  open,
  onOpenChange,
  onConfirm,
  onCloseAutoFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  /** Opened from state (no trigger): the caller puts focus back where it belongs. */
  onCloseAutoFocus?: (event: Event) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader icon="delete-02">
          <DialogTitle>Delete this post?</DialogTitle>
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
 * The ⋯ menu of a post (BLG-033, `116:5653` look, OD-197): Edit, View on site and Copy link (public posts),
 * Duplicate, Unschedule (scheduled), Move to drafts (published), Discard draft (published or scheduled with a saved
 * draft), separator, Delete. `withEdit` is false in the editor (BLG-046).
 */
export function RowMenu({
  post,
  onEdit,
  onDone,
  onReload,
  onConflict,
  prepare,
  unsavedEdits = false,
  withEdit = true,
  disabled = false,
}: {
  post: RowMenuPost;
  onEdit?: () => void;
  /** After a successful action, with the post the server answered (null after delete). */
  onDone: (action: PostAction, updated: AdminPost | null) => void;
  /** Reloads after a 409 (the list). */
  onReload: () => void;
  /** The editor's 409: its conflict alert instead of a reload (BLG-046). */
  onConflict?: () => void;
  /**
   * Runs before an action and answers the post to act on (the editor flushes its autosave and passes the current
   * version, except for Discard draft and Delete, which throw local edits away); null cancels the action (the caller
   * says why).
   */
  prepare?: (action: Exclude<PostAction, "copy" | "view">) => Promise<RowMenuPost | null>;
  unsavedEdits?: boolean;
  withEdit?: boolean;
  disabled?: boolean;
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const run = async (action: Exclude<PostAction, "copy" | "view">) => {
    const target = prepare ? await prepare(action) : post;
    if (!target) return;
    const result = await runPostAction(target, action, { onReload, onConflict });
    if (result !== false) onDone(action, result);
  };
  const copy = () => copyPostLink(post.slug);
  const label = post.title || "Untitled post";
  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            disabled={disabled}
            aria-label={`More actions for ${label}`}
            data-slot="blog-row-menu-trigger"
            className="relative z-10 inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md border border-input bg-background text-foreground outline-none hover:bg-accent focus-visible:ring-focus active:bg-border disabled:pointer-events-none disabled:opacity-50"
          >
            <Icon name="more-horizontal" size={22} />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" data-slot="blog-row-menu">
          {withEdit ? (
            <DropdownMenuItem icon="pencil-edit-02" onSelect={onEdit}>
              Edit
            </DropdownMenuItem>
          ) : null}
          {isPublicPost(post) ? (
            <>
              <DropdownMenuItem
                icon="view"
                onSelect={() => window.open(`/blog/${post.slug}`, "_blank", "noopener")}
              >
                View on site
              </DropdownMenuItem>
              <DropdownMenuItem icon="link-01" onSelect={() => void copy()}>
                Copy link
              </DropdownMenuItem>
            </>
          ) : null}
          <DropdownMenuItem icon="copy-01" onSelect={() => void run("duplicate")}>
            Duplicate
          </DropdownMenuItem>
          {post.status === "scheduled" ? (
            <DropdownMenuItem icon="calendar-03" onSelect={() => void run("unschedule")}>
              Unschedule
            </DropdownMenuItem>
          ) : null}
          {post.status === "published" ? (
            <DropdownMenuItem icon="note-edit" onSelect={() => void run("unpublish")}>
              Move to drafts
            </DropdownMenuItem>
          ) : null}
          {canDiscard(post) ? (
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
      <DeletePostDialog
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
        onConfirm={() => {
          setDiscardOpen(false);
          void run("discard");
        }}
      />
    </>
  );
}
