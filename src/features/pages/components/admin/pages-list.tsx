import Link from "next/link";
import type { MouseEvent } from "react";
import { Icon } from "@/shared/ui/icon/icon";
import { StatusBadge } from "@/shared/ui/status-badge";
import { pageLabel, pagePathLabel, updatedLabel } from "../../lib/admin";
import type { AdminPage } from "../../schemas/pages";

/**
 * The Pages list (PGS-031, PGS-050; undrawn, OD-209): one row per page in the fixed order, in the Education list look
 * (`97:3152`: a `card` with Shadow/sm and 1102x76 rows, padding 16, gap 16, `surface-subtle`) from `lg`, and 358-wide
 * cards (the `108:5117` look: radius xl, 1px `border`, `card`, padding 14/8/14/14) below it. Each row: the 40px
 * `file-01` tile, the name (Label/Strong) over the path (Mono/Small), "Updated <date>" (Caption) when there is a
 * content date, the status badge and the Edit icon button (32px drawn, 44px hit area). The name is a link stretched
 * over the whole row, so the row opens the editor.
 */
export function PagesList({
  pages,
  onNavigate,
}: {
  pages: readonly AdminPage[];
  /** The leave guard of the Footer card (ADM-037). */
  onNavigate?: (href: string, event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  return (
    <ul
      aria-label="Pages"
      data-slot="pages-list-card"
      className="flex flex-col gap-space-4 lg:gap-0 lg:overflow-hidden lg:rounded-xl lg:border lg:border-border lg:bg-card lg:shadow-sm"
    >
      {pages.map((page) => {
        const href = `/admin/pages/${page.key}`;
        const label = pageLabel(page.key);
        const updated = page.contentUpdatedAt ? updatedLabel(page.contentUpdatedAt) : null;
        return (
          <li
            key={page.key}
            data-slot="pages-row"
            data-key={page.key}
            className="relative flex items-center gap-space-3 rounded-xl border border-border bg-card py-[14px] pr-space-2 pl-[14px] has-[a:focus-visible]:ring-focus lg:gap-space-4 lg:rounded-none lg:border-0 lg:border-b lg:bg-surface-subtle lg:p-space-4 lg:last:border-b-0 lg:hover:bg-accent"
          >
            <span
              aria-hidden="true"
              data-slot="pages-row-icon"
              className="hidden size-10 shrink-0 items-center justify-center rounded-md bg-muted p-space-2-5 text-foreground lg:flex"
            >
              <Icon name="file-01" size={20} />
            </span>
            <div data-slot="pages-row-text" className="flex min-w-px flex-1 flex-col gap-space-0-5">
              <Link
                href={href}
                onClick={(event) => onNavigate?.(href, event)}
                data-slot="pages-row-name"
                className="truncate text-label-strong leading-[19px] text-foreground outline-none after:absolute after:inset-0 after:rounded-xl lg:after:rounded-none"
              >
                {label}
              </Link>
              <span
                data-slot="pages-row-path"
                className="truncate text-mono-small leading-4 text-muted-foreground"
              >
                {pagePathLabel(page.key)}
              </span>
              {updated ? (
                <span className="text-caption leading-4 text-muted-foreground lg:hidden">
                  {updated}
                </span>
              ) : null}
            </div>
            {updated ? (
              <span
                data-slot="pages-row-updated"
                className="hidden shrink-0 text-caption leading-4 text-muted-foreground lg:block"
              >
                {updated}
              </span>
            ) : null}
            {page.key === "not_found" ? null : (
              <span className="shrink-0">
                <StatusBadge status={page.status} />
              </span>
            )}
            <Link
              href={href}
              onClick={(event) => onNavigate?.(href, event)}
              aria-label={`Edit ${label}`}
              data-slot="pages-row-edit"
              className="relative z-10 flex size-8 shrink-0 items-center justify-center rounded-md border border-input bg-background text-foreground outline-none after:absolute after:-inset-[7px] hover:bg-surface-subtle focus-visible:ring-focus lg:mr-1.5"
            >
              <Icon name="pencil-edit-02" size={16} />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
