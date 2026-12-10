// client: the Pages screen holds the Footer card's form and guards the row links while it has edits (PGS-031, PGS-032)
"use client";

import { useRouter } from "next/navigation";
import type { MouseEvent } from "react";
import { selectDirtyTotal, useUnsavedChanges } from "@/features/admin-shell/client";
import type { AdminPagesOverview } from "../../schemas/pages";
import { FooterCard } from "./footer-card";
import { PagesList } from "./pages-list";

/**
 * `/admin/pages` (PGS-031, PGS-032, PGS-050; undrawn, OD-209): the page header (Admin H1 and Body/Small, the
 * Education list header look `97:3147`; below `lg` the app bar carries the title), the Pages list and the Footer card
 * in one column.
 */
export function PagesAdmin({ initial, year }: { initial: AdminPagesOverview; year: number }) {
  const router = useRouter();
  const guard = (href: string, event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)
      return;
    if (selectDirtyTotal(useUnsavedChanges.getState()) === 0) return;
    event.preventDefault();
    void useUnsavedChanges
      .getState()
      .confirmLeave()
      .then((leave) => {
        if (leave) router.push(href);
      });
  };
  return (
    <div data-slot="pages-admin" className="flex flex-col gap-space-4 pb-space-6 lg:gap-space-6">
      <div data-slot="pages-list-header" className="flex flex-col gap-space-1">
        <h1 className="sr-only lg:not-sr-only lg:text-heading-admin-page lg:text-foreground">
          Pages
        </h1>
        <p className="hidden text-body-small text-foreground-secondary lg:block">
          About, legal pages and the footer. Each page is public only while it has text and Show on
          site is on.
        </p>
      </div>
      <PagesList pages={initial.pages} onNavigate={guard} />
      <FooterCard
        footer={initial.footer}
        pages={initial.pages}
        placeholders={initial.placeholders}
        year={year}
      />
    </div>
  );
}
