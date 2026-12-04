// client: Radix Dialog keeps open state, focus trap and scroll lock in the browser
"use client";

import type { ComponentProps, ReactNode } from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Icon } from "@/shared/ui/icon/icon";
import type { IconName } from "@/shared/ui/icon/icons";

/*
 * Figma Dialog 87:873 (440x184): `background`, 1px `border`, radius 2xl (16), Shadow/lg, padding 24, gap 20.
 * Header (gap 16): a 40px `destructive-muted` circle (padding 10) with a 20px `destructive` delete-02, and a
 * stack (gap 6) of the title (Heading/H3 `foreground`, a 24px line box in Figma, pinned) and the body
 * (Body/Small `foreground-secondary`). Actions: right-aligned, gap 8, items at the top (Outline Cancel 40
 * high, Destructive confirm 38 high, the project Button). Description: "Blocking confirmation. Title asks
 * the question, body states the consequence, confirm button names the action."
 * The node has no scrim; the scrim is the `overlay` token at 45% layer opacity, the value the only Figma
 * overlay node draws (Overlay / Menu sheet 2025:1982, docs/figma-issues.md).
 * Radix gives the modal behaviour: focus moves in and is trapped, Escape and the scrim close it, focus
 * returns to the trigger, page scroll is locked. The content is portalled to <body>, under <html>, so it
 * takes the theme classes there.
 */

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

type DialogContentProps = ComponentProps<typeof DialogPrimitive.Content> & {
  /** Portal target (default: document.body). */
  container?: HTMLElement | null;
};

export function DialogContent({ container, className, children, ...props }: DialogContentProps) {
  return (
    <DialogPrimitive.Portal container={container}>
      <DialogPrimitive.Overlay
        data-slot="dialog-overlay"
        className="fixed inset-0 z-50 bg-overlay opacity-45"
      />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        className={[
          "fixed top-1/2 left-1/2 z-50 flex w-[440px] max-w-[calc(100%-32px)] -translate-x-1/2 -translate-y-1/2 flex-col gap-space-5 rounded-2xl border border-border bg-background p-space-6 shadow-lg outline-none",
          className,
        ]
          .filter(Boolean)
          .join(" ")}
        {...props}
      >
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

/** The Figma Header: the optional icon circle (destructive or warning tone) and the text stack. */
export function DialogHeader({
  icon,
  tone = "destructive",
  children,
}: {
  icon?: IconName;
  tone?: "destructive" | "warning";
  children: ReactNode;
}) {
  return (
    <div data-slot="dialog-header" className="flex items-start gap-space-4">
      {icon ? (
        <span
          data-slot="dialog-icon"
          className={`flex shrink-0 rounded-full p-space-2-5 ${
            tone === "warning"
              ? "bg-warning-subtle text-warning-foreground"
              : "bg-destructive-muted text-destructive"
          }`}
        >
          <Icon name={icon} size={20} />
        </span>
      ) : null}
      <div data-slot="dialog-text" className="flex min-w-px flex-1 flex-col gap-space-1-5">
        {children}
      </div>
    </div>
  );
}

export function DialogTitle({ children }: { children: ReactNode }) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className="text-heading-h3 leading-6 text-foreground"
    >
      {children}
    </DialogPrimitive.Title>
  );
}

export function DialogDescription({ children }: { children: ReactNode }) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className="text-body-small text-foreground-secondary"
    >
      {children}
    </DialogPrimitive.Description>
  );
}

/** The Figma Actions row: right-aligned, gap 8, items at the top. */
export function DialogFooter({ children }: { children: ReactNode }) {
  return (
    <div data-slot="dialog-footer" className="flex items-start justify-end gap-space-2">
      {children}
    </div>
  );
}
