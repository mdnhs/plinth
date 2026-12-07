import Link from "next/link";
import { Icon } from "@/shared/ui/icon/icon";
import type { AdminSidebarItem } from "@/shared/ui/admin/sidebar";
import type { AdminNavCount } from "../server/nav-count-registry";

/**
 * Mobile Content rows (`/admin/content`, ADM-033). A slice that registers a nav count (EXP-078) adds its summary
 * line under the label and the count pill. Figma `108:4926` Content types: `card`, 1px `border`, radius xl; rows
 * (`108:4934` Row / Experience) min 56 high, padding 12/12/12/14, gap 12, a 1px `border` between rows; Icon wrap
 * `muted`, padding 8, radius lg, 20px icon; Label/Strong + Caption summary (gap 2); `108:4940` Count: `muted`
 * fill, 8/2 padding, full radius, Label/XSmall `muted-foreground`; 18px arrow-right-02 in `foreground`.
 */
export function AdminContentList({
  routes,
  counts = {},
}: {
  routes: readonly AdminSidebarItem[];
  counts?: Record<string, AdminNavCount>;
}) {
  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-card">
      {routes.map((item, idx) => {
        const stat = counts[item.href];
        return (
          <Link
            key={item.href}
            href={item.href}
            data-slot="content-row"
            className={[
              "flex min-h-14 items-center gap-space-3 py-space-3 pr-space-3 pl-[14px] text-label-strong text-foreground outline-none hover:bg-surface-subtle focus-visible:ring-focus",
              idx < routes.length - 1 ? "border-b border-border" : "",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            <span
              aria-hidden="true"
              data-slot="content-icon"
              className="flex shrink-0 rounded-lg bg-muted p-space-2 text-foreground"
            >
              <Icon name={item.icon} size={20} />
            </span>
            {stat?.summary ? (
              <span className="flex min-w-px flex-1 flex-col gap-space-0-5">
                <span className="truncate leading-[19px]">{item.label}</span>
                <span
                  data-slot="content-summary"
                  className={[
                    "truncate text-caption leading-4",
                    stat.tone === "error" ? "text-destructive" : "text-muted-foreground",
                  ].join(" ")}
                >
                  {stat.summary}
                </span>
              </span>
            ) : (
              <span className="min-w-px flex-1 truncate">{item.label}</span>
            )}
            {stat ? (
              <span
                data-slot="content-count"
                className="shrink-0 rounded-full bg-muted px-space-2 py-space-0-5 text-label-xsmall leading-4 text-muted-foreground"
              >
                {stat.count}
              </span>
            ) : null}
            <Icon name="arrow-right-02" size={18} className="shrink-0 text-foreground" />
          </Link>
        );
      })}
    </div>
  );
}
