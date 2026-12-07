// client: the page header, list card and tip bound to the admin list's state and handlers (EDU-030..EDU-032)
"use client";

import type { ReactNode, Ref } from "react";
import { Button } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/empty-state";
import { Icon } from "@/shared/ui/icon/icon";

export type EducationListProps = {
  /** No entries: the card is replaced by the first-run empty state (OD-165). */
  empty: boolean;
  /** The rows (`EducationRow`), already in order. */
  children: ReactNode;
  /** The polite live region text of a reorder (EDU-031). */
  announcement: string;
  addRef: Ref<HTMLButtonElement>;
  onAdd: (opener: HTMLElement) => void;
};

/**
 * `/admin/education` content (Figma `97:2996` Content `97:3137`, gap 24): page header `97:3147` (title block gap 4,
 * Add education), the list card `97:3152` (radius xl, 1px `border`, `card`, Shadow/sm) and the tip `97:3179`
 * (16px alert-circle, gap 8, Caption `muted-foreground`). No tabs, search, checkboxes or row menu (OD-165).
 */
export function EducationList({
  empty,
  children,
  announcement,
  addRef,
  onAdd,
}: EducationListProps) {
  return (
    <div className="flex flex-col gap-space-6" data-slot="education-list-page">
      <div data-slot="education-list-header" className="flex items-end gap-space-4">
        <div className="flex min-w-px flex-1 flex-col gap-space-1">
          <h1 className="text-heading-admin-page text-foreground">Education</h1>
          <p className="text-body-small text-foreground-secondary">
            Degrees and courses. Short entries edit in a side panel — no page change.
          </p>
        </div>
        <div data-slot="education-list-actions" className="flex shrink-0 items-center gap-space-2">
          {/* Width pinned to Figma (145): Chrome sets the Manrope label about 1px narrower. */}
          <Button
            ref={addRef}
            leadingIcon="plus-sign"
            className="w-[145px]"
            onClick={(e) => onAdd(e.currentTarget)}
          >
            Add education
          </Button>
        </div>
      </div>

      <p className="sr-only" aria-live="polite" data-slot="education-live-region">
        {announcement}
      </p>

      {empty ? (
        // First run (OD-165, the `101:4484` look): the 520-wide Empty State, centred in the card.
        <div
          data-slot="education-list-card"
          className="overflow-hidden rounded-xl border border-border bg-card shadow-sm"
        >
          <div data-slot="education-first-run" className="mx-auto w-full max-w-[520px]">
            <EmptyState
              icon="mortarboard-01"
              title="No education yet"
              description="Add a degree, course or certificate. It appears in the Education section of your homepage."
              action={
                <Button leadingIcon="plus-sign" onClick={(e) => onAdd(e.currentTarget)}>
                  Add education
                </Button>
              }
            />
          </div>
        </div>
      ) : (
        <ul
          aria-label="Education entries"
          data-slot="education-list-card"
          className="overflow-hidden rounded-xl border border-border bg-card shadow-sm"
        >
          {children}
        </ul>
      )}

      {/* Width pinned to Figma (537): Chrome sets the Manrope line about 1px narrower. It may wrap where the
          content is narrower than that (never wider than its column, no sideways scroll). */}
      <p
        data-slot="education-list-tip"
        className="flex w-[537px] max-w-full items-center gap-space-2 text-caption leading-4 text-muted-foreground"
      >
        <Icon name="alert-circle" size={16} className="shrink-0" />
        Add certifications or courses here too — mark them “Course” so they show in a smaller style.
      </p>
    </div>
  );
}
