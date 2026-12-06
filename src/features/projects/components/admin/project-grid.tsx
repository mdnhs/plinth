// client: grid cards with checkboxes and row menus bound to the list's client state (PRJ-035)
"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/shared/ui/icon/icon";
import { StatusBadge } from "@/shared/ui/status-badge";
import { projectHost } from "../../lib/format";
import { CoverThumb, HomepageBadge, SelectBox, WarningLine } from "./list-parts";
import type { ListRow } from "./project-table";

/**
 * Grid view (PRJ-035, OD-143, undrawn): the same rows as cards in 3 columns, in the card look of `109:5128` (`card`,
 * 1px `border` (`destructive-border` for a failing draft, `109:5113`), radius xl, padding 10/8/10/10, gap 12; 64px cover;
 * name, mono host or the warning line, Status badge) with the row's checkbox in front and its menu (or Continue).
 */
export function ProjectGrid({
  rows,
  onSelect,
  menu,
  empty,
}: {
  rows: ListRow[];
  onSelect: (id: string, checked: boolean) => void;
  menu: (row: ListRow) => ReactNode;
  empty: ReactNode;
}) {
  if (rows.length === 0) {
    return (
      <div
        data-slot="project-grid-empty"
        className="overflow-hidden rounded-xl border border-border bg-card shadow-sm"
      >
        {empty}
      </div>
    );
  }
  return (
    <ul aria-label="Projects" data-slot="project-grid" className="grid grid-cols-3 gap-space-4">
      {rows.map((row) => {
        const { item, name } = row;
        const host = projectHost(item.editing.liveUrl);
        return (
          <li
            key={item.id}
            data-slot="project-card"
            data-selected={row.selected || undefined}
            data-warning={row.warning ? true : undefined}
            className="flex min-w-0 items-center gap-space-3 rounded-xl border border-border bg-card py-space-2-5 pr-space-2 pl-space-2-5 data-[selected]:bg-brand-subtle data-[warning]:border-destructive-border"
          >
            <SelectBox
              name={name}
              checked={row.selected}
              onChange={(checked) => onSelect(item.id, checked)}
            />
            <CoverThumb url={row.thumbUrl} shape="card" />
            <div className="flex min-w-px flex-1 flex-col items-start gap-space-1">
              <span className="flex max-w-full min-w-px items-center gap-space-2">
                <Link
                  href={`/admin/projects/${item.id}`}
                  className="truncate rounded-xs text-label-strong leading-[19px] text-foreground outline-none hover:underline focus-visible:ring-focus"
                >
                  {name}
                </Link>
                {row.onHomepage ? <HomepageBadge /> : null}
              </span>
              {row.warning ? (
                <WarningLine text={row.warning} />
              ) : host ? (
                <span className="max-w-full truncate text-mono-small leading-4 text-muted-foreground">
                  {host}
                </span>
              ) : null}
              <StatusBadge status={item.status} />
            </div>
            {row.warning ? (
              <Link
                href={`/admin/projects/${item.id}`}
                aria-label={`Continue ${name}`}
                className="inline-flex size-10 shrink-0 items-center justify-center rounded-full text-foreground outline-none hover:bg-accent focus-visible:ring-focus"
              >
                <Icon name="arrow-right-02" size={22} />
              </Link>
            ) : (
              menu(row)
            )}
          </li>
        );
      })}
    </ul>
  );
}
