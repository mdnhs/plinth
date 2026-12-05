import Link from "next/link";
import { Icon } from "@/shared/ui/icon/icon";
import type { AdminSidebarItem } from "@/shared/ui/admin/sidebar";
import type { AdminNavCount } from "../server/nav-count-registry";

/**
 * Mobile Content rows (`/admin/content`, ADM-033). A slice that registers a nav count (EXP-078) adds its summary
 * line under the label and the count pill (Figma `108:4934` Row / Experience: Caption summary, `108:4940` Count:
 * `muted` fill, 8/2 padding, full radius, Label/XSmall `muted-foreground`).
 */
export function AdminContentList({
  routes,
  counts = {},
}: {
  routes: readonly AdminSidebarItem[];
  counts?: Record<string, AdminNavCount>;
}) {
  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-background">
      {routes.map((item, idx) => {
        const stat = counts[item.href];
        return (
          <Link
            key={item.href}
            href={item.href}
            className={[
              "flex items-center gap-space-3 px-space-4 py-space-3-5 text-label-strong text-foreground outline-none hover:bg-surface-subtle focus-visible:ring-focus",
              idx > 0 ? "border-t border-border" : "",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            <span
              aria-hidden="true"
              className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground"
            >
              <Icon name={item.icon} size={18} />
            </span>
            {stat?.summary ? (
              <span className="flex min-w-px flex-1 flex-col gap-space-0-5">
                <span className="truncate">{item.label}</span>
                <span className="truncate text-caption text-muted-foreground">{stat.summary}</span>
              </span>
            ) : (
              <span className="min-w-px flex-1 truncate">{item.label}</span>
            )}
            {stat ? (
              <span
                data-slot="content-count"
                className="shrink-0 rounded-full bg-muted px-space-2 py-space-0-5 text-label-xsmall text-muted-foreground"
              >
                {stat.count}
              </span>
            ) : null}
            <Icon name="arrow-right-02" size={16} className="text-muted-foreground" />
          </Link>
        );
      })}
    </div>
  );
}
