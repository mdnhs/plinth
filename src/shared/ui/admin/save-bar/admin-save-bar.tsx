// client: interactive Discard, Save draft and Publish actions
"use client";

import { useRef } from "react";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";
import { useToastClearance } from "@/shared/ui/toast";

export type AdminSaveBarState = "dirty" | "saving" | "saved";

export type AdminSaveBarProps = {
  state: AdminSaveBarState;
  dirtyCount?: number;
  savedDetail?: string;
  onDiscard?: () => void;
  onSaveDraft?: () => void;
  onPublish?: () => void;
  /** Saving is impossible right now (offline, ADM-064): Save draft and Publish are disabled. */
  disabled?: boolean;
  /**
   * One primary button (calling `onPublish`) instead of Save draft + Publish, for a form whose Save publishes
   * (PGS-033, OD-158, OD-210): enabled only while there is something to save. Undrawn: the Publish button of `87:730`.
   */
  single?: { label: string; busyLabel: string };
  className?: string;
};

/*
 * Figma Admin / Save Bar 87:837 (Dirty 87:730, Saving 87:765, Saved 87:806): 760x62, `background`,
 * 1px `border`, radius xl (14), Shadow/md, px 16 py 10, gap 12. Dirty: 8px warning dot + "Unsaved changes"
 * + "· N fields edited". Saving: 16px refresh icon + "Saving…", all buttons disabled (Publish reads
 * "Publishing…"). Saved: 16px brand-foreground checkmark-circle-02 + "All changes saved" + detail,
 * Discard and Save draft disabled, Publish enabled.
 */
export function AdminSaveBar({
  state,
  dirtyCount = 0,
  savedDetail,
  onDiscard,
  onSaveDraft,
  onPublish,
  disabled = false,
  single,
  className,
}: AdminSaveBarProps) {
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
      data-slot="admin-save-bar"
      data-state={state}
      className={[
        "flex w-[760px] max-w-full items-center gap-space-3 rounded-xl border border-border bg-background px-space-4 py-space-2-5 shadow-md",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div
        data-slot="admin-save-bar-status"
        className="flex min-w-px flex-1 items-center gap-space-2 overflow-hidden"
      >
        {isDirty ? (
          <>
            <span
              data-slot="admin-save-bar-dot"
              aria-hidden="true"
              className="size-2 shrink-0 rounded-full bg-warning"
            />
            <span
              data-slot="admin-save-bar-title"
              className="shrink-0 text-label-strong leading-[19px] whitespace-nowrap text-foreground"
            >
              Unsaved changes
            </span>
            <span
              data-slot="admin-save-bar-detail"
              className="truncate text-body-small whitespace-nowrap text-muted-foreground"
            >
              · {dirtyCount} {fieldWord} edited
            </span>
          </>
        ) : null}

        {isSaving ? (
          <>
            <Icon name="refresh" size={16} className="text-muted-foreground" />
            <span
              data-slot="admin-save-bar-title"
              className="shrink-0 text-label-strong leading-[19px] whitespace-nowrap text-muted-foreground"
            >
              Saving…
            </span>
          </>
        ) : null}

        {isSaved ? (
          <>
            <Icon name="checkmark-circle-02" size={16} className="text-brand-foreground" />
            <span
              data-slot="admin-save-bar-title"
              className="shrink-0 text-label-strong leading-[19px] whitespace-nowrap text-foreground"
            >
              All changes saved
            </span>
            {savedDetail ? (
              <span
                data-slot="admin-save-bar-detail"
                className="truncate text-body-small whitespace-nowrap text-muted-foreground"
              >
                · {savedDetail}
              </span>
            ) : null}
          </>
        ) : null}
      </div>

      <Button variant="ghost" disabled={!isDirty} onClick={onDiscard}>
        Discard
      </Button>
      {single ? (
        <Button variant="primary" disabled={!isDirty || disabled} onClick={onPublish}>
          {isSaving ? single.busyLabel : single.label}
        </Button>
      ) : (
        <>
          <Button variant="outline" disabled={!isDirty || disabled} onClick={onSaveDraft}>
            Save draft
          </Button>
          <Button variant="primary" disabled={isSaving || disabled} onClick={onPublish}>
            {isSaving ? "Publishing…" : "Publish"}
          </Button>
        </>
      )}
    </div>
  );
}
