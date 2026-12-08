// client: the Post settings bottom sheet of the mobile editor (BLG-052, OD-172 look)
"use client";

import type { ReactNode } from "react";
import { SideSheetEditor } from "@/features/content-editor/client";
import { SettingsColumn, type SettingsColumnProps } from "./settings-column";

/**
 * Post settings below lg (BLG-052; undrawn, OD-198 with the OD-172 look): the shared side-sheet editor frame in its
 * full-height bottom form (grabber, "Post settings" with Close, the body single column with padding 16) holding the
 * settings column's fields, and the editor's Mobile Action Bar as its footer, so Publish and Schedule stay at hand.
 * Edits go through the editor's own state and autosave: closing never asks (nothing is held in the sheet), and the
 * sheet's bottom edge rides on the visual viewport while the on-screen keyboard is open (the frame's keyboard inset).
 */
export function MobileSettingsSheet({
  open,
  onOpenChange,
  settings,
  footer,
  onCloseAutoFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  settings: Omit<SettingsColumnProps, "variant">;
  footer: ReactNode;
  /** Where focus goes when the sheet closes (it opens from state, BLG-052). */
  onCloseAutoFocus: (event: Event) => void;
}) {
  return (
    <SideSheetEditor
      open={open}
      title="Post settings"
      description="URL, excerpt, tags and sharing"
      onRequestClose={() => onOpenChange(false)}
      footer={footer}
      mobileFooter={footer}
      // The post's edits are the editor's (registered as "blog"); the sheet holds none of its own.
      dirtyCount={0}
      formId="blog-settings"
      noun="post"
      slot="blog-settings-sheet"
      onCloseAutoFocus={onCloseAutoFocus}
    >
      <SettingsColumn {...settings} variant="sheet" />
    </SideSheetEditor>
  );
}
