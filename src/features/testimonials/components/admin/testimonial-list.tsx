// client: the page header and list card bound to the admin list's state and handlers (TST-030..TST-032)
"use client";

import type { ReactNode, Ref } from "react";
import { Button } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/empty-state";

export type TestimonialListProps = {
  /** No testimonials: the card holds the first-run empty state (TST-032). */
  empty: boolean;
  /** The rows (`TestimonialRow`), already in order. */
  children: ReactNode;
  /** The polite live region text of a reorder (TST-031). */
  announcement: string;
  addRef: Ref<HTMLButtonElement>;
  onAdd: (opener: HTMLElement) => void;
};

/**
 * `/admin/testimonials` content (undrawn, OD-231: the Education `97:2996` look, gap 24): the page header (title block
 * gap 4, Add testimonial) and the list card (radius xl, 1px `border`, `card`, Shadow/sm). No tabs, search,
 * checkboxes, bulk bar or row menu.
 */
export function TestimonialList({
  empty,
  children,
  announcement,
  addRef,
  onAdd,
}: TestimonialListProps) {
  return (
    <div className="flex flex-col gap-space-6" data-slot="testimonials-list-page">
      <div data-slot="testimonials-list-header" className="flex items-end gap-space-4">
        <div className="flex min-w-px flex-1 flex-col gap-space-1">
          <h1 className="text-heading-admin-page text-foreground">Testimonials</h1>
          <p className="text-body-small text-foreground-secondary">
            Quotes from teammates and clients. Short entries edit in a side panel — no page change.
          </p>
        </div>
        <div
          data-slot="testimonials-list-actions"
          className="flex shrink-0 items-center gap-space-2"
        >
          <Button ref={addRef} leadingIcon="plus-sign" onClick={(e) => onAdd(e.currentTarget)}>
            Add testimonial
          </Button>
        </div>
      </div>

      <p className="sr-only" aria-live="polite" data-slot="testimonials-live-region">
        {announcement}
      </p>

      {empty ? (
        // First run (TST-032, the `101:4484` look): the 520-wide Empty State, centred in the card.
        <div
          data-slot="testimonials-list-card"
          className="overflow-hidden rounded-xl border border-border bg-card shadow-sm"
        >
          <div data-slot="testimonials-first-run" className="mx-auto w-full max-w-[520px]">
            <EmptyState
              icon="quote-down"
              title="No testimonials yet"
              description="Add a quote from a teammate or client. It appears in the Testimonials section of your homepage."
              action={
                <Button leadingIcon="plus-sign" onClick={(e) => onAdd(e.currentTarget)}>
                  Add testimonial
                </Button>
              }
            />
          </div>
        </div>
      ) : (
        <ul
          aria-label="Testimonials"
          data-slot="testimonials-list-card"
          className="overflow-hidden rounded-xl border border-border bg-card shadow-sm"
        >
          {children}
        </ul>
      )}
    </div>
  );
}
