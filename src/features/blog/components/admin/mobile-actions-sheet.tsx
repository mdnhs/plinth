// client: the post actions bottom sheet of the mobile list and its delete and discard confirms (BLG-051)
"use client";

import { useState } from "react";
import { DiscardDraftDialog } from "@/features/admin-shell/client";
import { ActionsSheet, ActionsSheetItem } from "@/features/content-editor/client";
import { Sheet } from "@/shared/ui/sheet";
import {
  DeletePostDialog,
  canDiscard,
  copyPostLink,
  isPublicPost,
  runPostAction,
  type PostAction,
  type RowMenuPost,
} from "./row-menu";

/**
 * The mobile list's ⋯ sheet (BLG-051; undrawn, OD-198: the `108:5227` look of the shared `ActionsSheet`): title = the
 * post title, subtitle `Status · date`; the rows of the desktop row menu (BLG-033) with its rules, confirms and
 * toasts: Edit, View on site and Copy link (public posts), Duplicate, Unschedule (scheduled), Move to drafts
 * (published), Discard draft (published or scheduled with a saved draft), separator, Delete.
 */
export function MobileActionsSheet({
  post,
  subtitle,
  open,
  onOpenChange,
  onDone,
  onReload,
  returnFocus,
}: {
  post: RowMenuPost | null;
  subtitle: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: (action: PostAction) => void;
  /** Reloads the list after a 409 toast's Reload. */
  onReload: () => void;
  /** The ⋯ button that opened the sheet: focus returns there on close. */
  returnFocus?: () => HTMLElement | null;
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [target, setTarget] = useState<RowMenuPost | null>(null);
  // The confirms open from state (no trigger): Cancel, Escape or a failed action return focus to the ⋯; after a
  // delete the card is gone and Radix keeps its default.
  const backToOpener = (event: Event) => {
    const opener = returnFocus?.();
    if (!opener?.isConnected) return;
    event.preventDefault();
    opener.focus();
  };
  const run = async (subject: RowMenuPost, action: Exclude<PostAction, "copy" | "view">) => {
    if ((await runPostAction(subject, action, { onReload })) !== false) onDone(action);
  };
  return (
    <>
      <Sheet open={open && post !== null} onOpenChange={onOpenChange}>
        {post ? (
          <ActionsSheet
            slotPrefix="blog"
            returnFocus={returnFocus}
            title={post.title || "Untitled post"}
            subtitle={subtitle}
          >
            <ActionsSheetItem icon="pencil-edit-02" href={`/admin/blog/${post.id}`}>
              Edit
            </ActionsSheetItem>
            {isPublicPost(post) ? (
              <>
                <ActionsSheetItem
                  icon="view"
                  onClick={() => window.open(`/blog/${post.slug}`, "_blank", "noopener")}
                >
                  View on site
                </ActionsSheetItem>
                <ActionsSheetItem icon="link-01" onClick={() => void copyPostLink(post.slug)}>
                  Copy link
                </ActionsSheetItem>
              </>
            ) : null}
            <ActionsSheetItem icon="copy-01" onClick={() => void run(post, "duplicate")}>
              Duplicate
            </ActionsSheetItem>
            {post.status === "scheduled" ? (
              <ActionsSheetItem icon="calendar-03" onClick={() => void run(post, "unschedule")}>
                Unschedule
              </ActionsSheetItem>
            ) : null}
            {post.status === "published" ? (
              <ActionsSheetItem icon="note-edit" onClick={() => void run(post, "unpublish")}>
                Move to drafts
              </ActionsSheetItem>
            ) : null}
            {canDiscard(post) ? (
              <ActionsSheetItem
                icon="cancel-01"
                onClick={() => {
                  setTarget(post);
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
                setTarget(post);
                setConfirmOpen(true);
              }}
            >
              Delete
            </ActionsSheetItem>
          </ActionsSheet>
        ) : null}
      </Sheet>
      <DeletePostDialog
        open={confirmOpen}
        onCloseAutoFocus={backToOpener}
        onOpenChange={setConfirmOpen}
        onConfirm={() => {
          setConfirmOpen(false);
          if (target) void run(target, "delete");
        }}
      />
      <DiscardDraftDialog
        open={discardOpen}
        onCloseAutoFocus={backToOpener}
        onOpenChange={setDiscardOpen}
        onConfirm={() => {
          setDiscardOpen(false);
          if (target) void run(target, "discard");
        }}
      />
    </>
  );
}
