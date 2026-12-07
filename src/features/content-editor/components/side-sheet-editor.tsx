// client: the side-panel editor frame owns the Radix modal, the unsaved-changes registration and the leave check
"use client";

import { Dialog as SheetPrimitive } from "radix-ui";
import { useCallback, useEffect, useRef, type ReactNode } from "react";
import { useUnsavedChanges } from "@/features/admin-shell/client";
import { Icon } from "@/shared/ui/icon/icon";
import { Sheet, SheetContent } from "@/shared/ui/sheet";

/**
 * Closing a side sheet (EDU-038): a clean sheet closes at once; a dirty one first asks the shared leave dialog
 * ("You changed N fields on this <noun>…") and closes only on Discard changes. For the frame's ×, Esc and scrim and
 * the caller's Cancel.
 */
export function useSideSheetClose(dirtyCount: number, onRequestClose: () => void) {
  const pending = useRef(false);
  return useCallback(async () => {
    if (pending.current) return;
    if (dirtyCount > 0) {
      pending.current = true;
      try {
        if (!(await useUnsavedChanges.getState().confirmLeave())) return;
      } finally {
        pending.current = false;
      }
    }
    onRequestClose();
  }, [dirtyCount, onRequestClose]);
}

export type SideSheetEditorProps = {
  open: boolean;
  /** The sheet's name ("Edit education" / "Add education"). */
  title: string;
  /** The subtitle under the title, read as the dialog's description. */
  description: string;
  /** Called once the sheet may close (clean, or Discard changes chosen). */
  onRequestClose: () => void;
  footer: ReactNode;
  children: ReactNode;
  /** Edited fields; registered in the unsaved-changes store while open (EDU-038, ADM-036). */
  dirtyCount: number;
  /** What the form edits, for the leave dialog ("on this entry"). */
  noun?: string;
  /** The unsaved-changes store key. */
  formId: string;
  /** `data-slot` prefix of the header, body and footer; default `side-sheet`. */
  slot?: string;
};

/**
 * The side-panel editor frame (Figma `Sheet / Edit education` 97:3186, shared with the Tech stack slice): a labelled
 * modal dialog docked right, 480 wide from lg up (full screen below, OD-166). Header 97:3187: padding 18/16/18/24,
 * gap 12, bottom `border`; title Heading/H3 and the Caption subtitle 2 apart; Close 36 (padding 8, radius md, 20px
 * cancel-01). Body 97:3195 scrolls: padding 20/24, gap 18. Footer 97:3292: top `border`, padding 14/24, gap 8.
 * Radix traps focus and returns it to the opener; ×, Esc and the scrim go through the leave check.
 */
export function SideSheetEditor({
  open,
  title,
  description,
  onRequestClose,
  footer,
  children,
  dirtyCount,
  noun = "entry",
  formId,
  slot = "side-sheet",
}: SideSheetEditorProps) {
  const register = useUnsavedChanges((s) => s.register);
  const unregister = useUnsavedChanges((s) => s.unregister);
  useEffect(() => {
    if (open) register(formId, { dirtyCount, noun });
    else unregister(formId);
  }, [dirtyCount, formId, noun, open, register, unregister]);
  useEffect(() => () => unregister(formId), [formId, unregister]);

  const requestClose = useSideSheetClose(dirtyCount, onRequestClose);

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) void requestClose();
      }}
    >
      <SheetContent
        side="panel"
        data-slot={slot}
        // The scrim is handled by its own press (shared Sheet); Radix's outside press is then ignored for it, and a
        // toast (its Reload or Retry action) lives outside the sheet: using it is not a click on the scrim.
        onOverlayPointerDown={() => void requestClose()}
        // Focus starts on the first field of the body (Radix would pick the header's Close).
        onOpenAutoFocus={(event) => {
          const first = (event.currentTarget as HTMLElement | null)?.querySelector<HTMLElement>(
            `[data-slot="${slot}-body"] :is(input:not([type=file]), select, textarea, button):not(:disabled):not([tabindex="-1"])`,
          );
          if (first) {
            event.preventDefault();
            first.focus();
          }
        }}
        onInteractOutside={(event) => {
          const target = event.target as Element | null;
          if (target?.closest?.('[data-slot="toaster-item"], [data-slot="sheet-overlay"]'))
            event.preventDefault();
        }}
      >
        <div
          data-slot={`${slot}-header`}
          className="flex shrink-0 items-center gap-space-3 border-b border-border py-[18px] pr-space-4 pl-space-6"
        >
          <div className="flex min-w-px flex-1 flex-col gap-space-0-5">
            <SheetPrimitive.Title
              data-slot={`${slot}-title`}
              className="truncate text-heading-h3 leading-6 text-foreground"
            >
              {title}
            </SheetPrimitive.Title>
            <SheetPrimitive.Description
              data-slot={`${slot}-description`}
              className="truncate text-caption leading-4 text-muted-foreground"
            >
              {description}
            </SheetPrimitive.Description>
          </div>
          <button
            type="button"
            aria-label="Close"
            data-slot={`${slot}-close`}
            onClick={() => void requestClose()}
            className="flex shrink-0 cursor-pointer rounded-md p-space-2 text-foreground outline-none hover:bg-accent active:bg-border focus-visible:ring-focus"
          >
            <Icon name="cancel-01" size={20} />
          </button>
        </div>
        <div
          data-slot={`${slot}-body`}
          className="flex min-h-px flex-1 flex-col gap-[18px] overflow-y-auto px-space-6 py-space-5"
        >
          {children}
        </div>
        <div
          data-slot={`${slot}-footer`}
          className="flex shrink-0 items-center gap-space-2 border-t border-border px-space-6 py-space-3-5"
        >
          {footer}
        </div>
      </SheetContent>
    </Sheet>
  );
}
