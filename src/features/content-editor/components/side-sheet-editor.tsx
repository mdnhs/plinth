// client: the side-panel editor frame owns the Radix modal, the unsaved-changes registration and the leave check
"use client";

import { Dialog as SheetPrimitive } from "radix-ui";
import {
  useCallback,
  useEffect,
  useRef,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
} from "react";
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

/** The `lg` breakpoint (Tailwind's 64rem): from here up the sheet is the side panel, below it the bottom sheet. */
const LG_UP = "(min-width: 64rem)";

function subscribeLgUp(onChange: () => void) {
  if (typeof window.matchMedia !== "function") return () => {};
  const query = window.matchMedia(LG_UP);
  query.addEventListener?.("change", onChange);
  return () => query.removeEventListener?.("change", onChange);
}

/**
 * Which form the sheet takes (EDU-051). The sheet's content is only mounted in the browser (Radix portals after
 * mount), so reading the media query here cannot mismatch the server HTML; without `matchMedia` it is the panel.
 */
function useLgUp() {
  return useSyncExternalStore(
    subscribeLgUp,
    () => (typeof window.matchMedia === "function" ? window.matchMedia(LG_UP).matches : true),
    () => true,
  );
}

/**
 * The on-screen keyboard of the bottom form (EDU-051). Whether the keyboard resizes the page (`resizes-content`) or
 * overlays it (iOS Safari, Chrome Android's default), the visible band is the visual viewport: the sheet's bottom
 * edge follows it (`--sheet-keyboard-inset` = `innerHeight - (height + offsetTop)`, at least 0, read by the Sheet
 * `panel` side below lg; `data-keyboard="open"` while it is above 0) and the focused field is scrolled into view
 * inside the body. It is recomputed on the viewport's `resize` and `scroll` (an overlaying keyboard pans it without
 * a resize), once per frame. A pinch zoom (`scale` not 1) also shrinks the viewport: then the last inset is kept, so
 * the sheet does not jump. Not run from lg up (the panel ignores the inset).
 */
function useKeyboardInset(
  enabled: boolean,
  content: RefObject<HTMLElement | null>,
  bodySlot: string,
) {
  useEffect(() => {
    if (!enabled) return;
    const viewport = window.visualViewport;
    const focusedField = () => {
      const active = document.activeElement as HTMLElement | null;
      return active && active.closest(`[data-slot="${bodySlot}"]`) ? active : null;
    };
    const update = () => {
      const el = content.current;
      if (!el || !viewport) return;
      if (Math.abs((viewport.scale ?? 1) - 1) > 0.01) return;
      const inset = Math.max(
        0,
        Math.round(window.innerHeight - (viewport.height + viewport.offsetTop)),
      );
      el.style.setProperty("--sheet-keyboard-inset", `${inset}px`);
      if (inset > 0) el.setAttribute("data-keyboard", "open");
      else el.removeAttribute("data-keyboard");
      focusedField()?.scrollIntoView?.({ block: "nearest" });
    };
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        update();
      });
    };
    // A field focused by a tap: the keyboard opens after it, so it is brought into view again on the resize.
    const onFocusIn = () => focusedField()?.scrollIntoView?.({ block: "nearest" });
    update();
    viewport?.addEventListener("resize", schedule);
    viewport?.addEventListener("scroll", schedule);
    document.addEventListener("focusin", onFocusIn);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      viewport?.removeEventListener("resize", schedule);
      viewport?.removeEventListener("scroll", schedule);
      document.removeEventListener("focusin", onFocusIn);
    };
  }, [enabled, content, bodySlot]);
}

export type SideSheetEditorProps = {
  open: boolean;
  /** The sheet's name ("Edit education" / "Add education"). */
  title: string;
  /** The subtitle under the title, read as the dialog's description. */
  description: string;
  /** Called once the sheet may close (clean, or Discard changes chosen). */
  onRequestClose: () => void;
  /** The panel footer (lg and up). */
  footer: ReactNode;
  /** The bottom sheet's footer below lg (the Mobile Action Bar, EDU-051); the panel footer when absent. */
  mobileFooter?: ReactNode;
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
 *
 * Below lg (EDU-051, OD-166, OD-172; undrawn) the same dialog is the full-height bottom sheet: the shared Bottom Sheet
 * grabber (`116:809`: 36x5 `border-strong` handle, 8 above and 10 below), the header with the Heading/H4 title (19px
 * line) and the Caption subtitle (padding 0/12/12/20, Close 36 with a 44px hit area), the body single column (padding
 * 16, gap 18) and `mobileFooter` docked at the bottom.
 */
export function SideSheetEditor({
  open,
  title,
  description,
  onRequestClose,
  footer,
  mobileFooter,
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
  const lgUp = useLgUp();
  const bottom = !lgUp;
  const contentRef = useRef<HTMLDivElement>(null);
  useKeyboardInset(open && bottom, contentRef, `${slot}-body`);

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) void requestClose();
      }}
    >
      <SheetContent
        ref={contentRef}
        side="panel"
        data-slot={slot}
        data-layout={bottom ? "bottom" : "panel"}
        // While the keyboard is up it covers the home indicator: the footer drops its 30px safe-area padding to 12.
        className="data-[keyboard=open]:[&_[data-slot=mobile-action-bar]]:pb-space-3"
        // The scrim is handled by its own press (shared Sheet), so Radix's outside press is ignored for it (one close
        // path, no double close).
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
          if (target?.closest?.('[data-slot="sheet-overlay"]')) event.preventDefault();
        }}
      >
        {bottom ? (
          <div
            data-slot={`${slot}-grabber`}
            aria-hidden="true"
            className="flex shrink-0 justify-center pt-space-2 pb-space-2-5"
          >
            <div className="h-[5px] w-9 rounded-[3px] bg-border-strong" />
          </div>
        ) : null}
        <div
          data-slot={`${slot}-header`}
          className="flex shrink-0 items-center gap-space-3 border-b border-border pt-0 pr-space-3 pb-space-3 pl-space-5 lg:py-[18px] lg:pr-space-4 lg:pl-space-6"
        >
          <div className="flex min-w-px flex-1 flex-col gap-space-0-5">
            <SheetPrimitive.Title
              data-slot={`${slot}-title`}
              className="truncate text-heading-h4 leading-[19px] text-foreground lg:text-heading-h3 lg:leading-6"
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
            // An invisible 4px ring makes the 36px button a 44px touch target (EDU-051) without changing its box.
            className="relative flex shrink-0 cursor-pointer rounded-md p-space-2 text-foreground outline-none after:absolute after:-inset-1 hover:bg-accent active:bg-border focus-visible:ring-focus"
          >
            <Icon name="cancel-01" size={20} />
          </button>
        </div>
        <div
          data-slot={`${slot}-body`}
          className="flex min-h-px flex-1 flex-col gap-[18px] overflow-y-auto overscroll-contain p-space-4 lg:px-space-6 lg:py-space-5"
        >
          {children}
        </div>
        {bottom && mobileFooter ? (
          <div data-slot={`${slot}-mobile-footer`} className="shrink-0">
            {mobileFooter}
          </div>
        ) : (
          <div
            data-slot={`${slot}-footer`}
            className="flex shrink-0 items-center gap-space-2 border-t border-border px-space-6 py-space-3-5"
          >
            {footer}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
