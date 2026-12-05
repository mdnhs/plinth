// client: interactive Save draft, Publish and Discard actions for mobile editors
"use client";

import { useRef } from "react";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";
import { useToastClearance } from "@/shared/ui/toast";
import type { AdminSaveBarState } from "@/shared/ui/admin/save-bar";

export type MobileActionBarProps = {
  state: AdminSaveBarState;
  dirtyCount?: number;
  savedDetail?: string;
  onDiscard?: () => void;
  onSaveDraft?: () => void;
  onPublish?: () => void;
  /** Saving is impossible (offline, ADM-064 / EXP-043): Save draft, Publish and Discard are disabled. */
  disabled?: boolean;
  className?: string;
};

/**
 * Sticky mobile editor action bar (`ADM-035..036`, Figma `107:4960`): compact status line above
 * full-width 2-column Save draft + Publish buttons with `Shadow/top` and safe-area padding.
 */
export function MobileActionBar({
  state,
  dirtyCount = 0,
  savedDetail,
  onDiscard,
  onSaveDraft,
  onPublish,
  disabled = false,
  className,
}: MobileActionBarProps) {
  const ref = useRef<HTMLDivElement>(null);
  // A floating or docked bar keeps the toasts above itself (ADM-035).
  useToastClearance(ref);
  const isDirty = state === "dirty";
  const isSaving = state === "saving";
  const isSaved = state === "saved";
  const fieldWord = dirtyCount === 1 ? "field" : "fields";

  return (
    <div
      ref={ref}
      data-slot="mobile-action-bar"
      data-state={state}
      className={[
        "flex w-full flex-col gap-space-2-5 border-t border-border bg-background px-space-4 pt-space-3 pb-[max(30px,env(safe-area-inset-bottom))] shadow-top",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div
        data-slot="mobile-action-bar-status"
        className="flex items-center justify-between gap-space-2 text-caption leading-4"
      >
        <div className="flex min-w-px flex-1 items-center gap-space-1-5">
          {isDirty ? (
            <>
              <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-warning" />
              <span className="truncate font-medium text-foreground">
                Unsaved changes · {dirtyCount} {fieldWord}
              </span>
            </>
          ) : null}

          {isSaving ? (
            <>
              <Icon name="refresh" size={14} className="text-muted-foreground" />
              <span className="truncate text-muted-foreground">Saving…</span>
            </>
          ) : null}

          {isSaved ? (
            <>
              <Icon name="checkmark-circle-02" size={14} className="text-brand" />
              <span className="truncate text-muted-foreground">
                All changes saved{savedDetail ? ` · ${savedDetail}` : ""}
              </span>
            </>
          ) : null}
        </div>

        {isDirty && onDiscard ? (
          <button
            type="button"
            onClick={onDiscard}
            disabled={disabled}
            // z-10: its 44px hit area overlaps the top of Publish's (10px apart) and wins there.
            className="relative z-10 shrink-0 cursor-pointer text-caption leading-4 text-muted-foreground underline underline-offset-2 outline-none after:absolute after:-inset-x-2 after:-inset-y-3.5 hover:text-foreground focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50"
          >
            Discard
          </button>
        ) : null}
      </div>

      {/* Figma Buttons 107:4914: Save draft 176 and Publish 174 wide at 390 (the node's flex split), Publish 38 high.
          An invisible ::after 3px above and below makes each a 44px touch target without changing the drawn size. */}
      <div className="grid grid-cols-[176fr_174fr] items-start gap-space-2">
        <Button
          variant="outline"
          disabled={!isDirty || disabled}
          onClick={onSaveDraft}
          className="relative w-full after:absolute after:inset-x-0 after:-inset-y-[3px]"
        >
          Save draft
        </Button>
        <Button
          variant="primary"
          disabled={isSaving || disabled}
          onClick={onPublish}
          className="relative w-full after:absolute after:inset-x-0 after:-inset-y-[3px]"
        >
          {isSaving ? "Publishing…" : "Publish"}
        </Button>
      </div>
    </div>
  );
}
