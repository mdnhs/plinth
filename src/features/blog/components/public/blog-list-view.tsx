import type { MouseEvent } from "react";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";
import { blogListView, type BlogTag } from "../../lib/list";
import type { BlogRowData } from "../../lib/row";
import { BlogRows } from "./blog-rows";

/*
 * The presentational parts of the `/blog` island (BLG-064, BLG-065): the chips and the paged list for one view. No
 * directive and no state, so the page renders them on the server as the prerendered fallback and the island (in
 * `blog-list.tsx`) renders them with the URL state.
 */

/** `/blog?tag=…&page=…` for a view, leaving out defaults (All, page 1). */
export function blogListHref(tag: string | null, page: number): string {
  const query = new URLSearchParams();
  if (tag) query.set("tag", tag);
  if (page > 1) query.set("page", String(page));
  const search = query.toString();
  return search ? `/blog?${search}` : "/blog";
}

function chipClass(pressed: boolean) {
  return (
    "flex cursor-pointer items-start rounded-full px-space-3 py-space-1-5 text-label-xsmall leading-4 whitespace-nowrap outline-none focus-visible:ring-focus " +
    // `2019:3097`: the active chip is `primary` without a border (38x28); the others have the 1px `border` (x30).
    (pressed
      ? "bg-primary text-primary-foreground"
      : "border border-border bg-background text-foreground hover:bg-accent")
  );
}

export type BlogFilterViewProps = {
  tags: BlogTag[];
  active: string | null;
  onSelect?: (slug: string | null) => void;
};

/**
 * The tag chips (`2019:3096`, 390 `65:4822`): "All" plus the public tags (most used first, then by name, OD-188), a
 * labelled group of toggle buttons (`aria-pressed`, BLG-086), Label/XSmall, padding 6/12, gap 6 with wrapping, 6
 * above. The page shows them only with two or more tags.
 */
export function BlogFilterView({ tags, active, onSelect }: BlogFilterViewProps) {
  const chips = [{ name: "All", slug: null as string | null }, ...tags];
  return (
    <div
      role="group"
      aria-label="Filter posts by topic"
      data-slot="blog-filter"
      className="flex flex-wrap content-start items-start gap-space-1-5 pt-space-1-5"
    >
      {chips.map((chip) => {
        const pressed = chip.slug === active;
        return (
          <button
            key={chip.slug ?? "all"}
            type="button"
            data-slot="blog-filter-chip"
            aria-pressed={pressed}
            // No handler on the server (the prerendered fallback): it cannot carry functions.
            onClick={onSelect ? () => onSelect(chip.slug) : undefined}
            className={chipClass(pressed)}
          >
            {chip.name}
          </button>
        );
      })}
    </div>
  );
}

const pageLink =
  "data-[disabled=true]:pointer-events-none data-[disabled=true]:cursor-default data-[disabled=true]:opacity-50";

function PageLink({
  label,
  href,
  disabled,
  slot,
  width,
  onNavigate,
}: {
  label: string;
  /** The drawn button width: the label is fixed copy, and Chrome sets "Older" 0.9px narrower than Figma. */
  width: string;
  href: string;
  disabled: boolean;
  slot: string;
  onNavigate?: (event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  return (
    <Button asChild variant="outline" className={`${pageLink} ${width}`}>
      {/* A disabled page link keeps its place and look (50%, as drawn) but has no target. */}
      <a
        data-slot={slot}
        data-disabled={disabled}
        {...(disabled ? { "aria-disabled": true, role: "link" } : { href, onClick: onNavigate })}
      >
        <span>{label}</span>
        <Icon name="arrow-right-02" size={16} />
      </a>
    </Button>
  );
}

export type BlogListContentProps = {
  rows: BlogRowData[];
  tag: string | null;
  page: number | string | null;
  onPage?: (page: number) => void;
};

/**
 * The rows of one view and the pagination row (`2019:3115`): "← Newer", "Page N of M" (Mono/Small) and "Older" in a
 * `nav` labelled "Pagination", 20 above; hidden with one page.
 */
export function BlogListContent({ rows, tag, page, onPage }: BlogListContentProps) {
  const view = blogListView(rows, { tag, page });
  // Without `onPage` (the server-rendered fallback) the links are plain navigations with no handler.
  const go = (target: number) =>
    onPage
      ? (event: MouseEvent<HTMLAnchorElement>) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
          event.preventDefault();
          onPage(target);
        }
      : undefined;
  return (
    <div data-slot="blog-list" className="flex w-full flex-col">
      <BlogRows rows={view.posts} label="Posts" headingLevel={2} slot="blog-list-rows" />
      {view.pageCount > 1 ? (
        <nav
          aria-label="Pagination"
          data-slot="blog-pagination"
          className="flex w-full items-center justify-between pt-space-5"
        >
          <PageLink
            label="← Newer"
            slot="blog-page-newer"
            width="w-[113px]"
            href={blogListHref(view.tag, view.page - 1)}
            disabled={view.page <= 1}
            onNavigate={go(view.page - 1)}
          />
          <p data-slot="blog-page-label" className="text-mono-small text-muted-foreground">
            Page {view.page} of {view.pageCount}
          </p>
          <PageLink
            label="Older"
            slot="blog-page-older"
            width="w-[92px]"
            href={blogListHref(view.tag, view.page + 1)}
            disabled={view.page >= view.pageCount}
            onNavigate={go(view.page + 1)}
          />
        </nav>
      ) : null}
    </div>
  );
}
