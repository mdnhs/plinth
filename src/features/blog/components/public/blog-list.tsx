// client: the active tag chip and the page live in the ?tag= / ?page= URL state (nuqs) over the prerendered rows.
"use client";

import { parseAsString, useQueryStates } from "nuqs";
import type { MouseEvent } from "react";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";
import { blogListView, type BlogTag } from "../../lib/list";
import type { BlogRowData } from "../../lib/row";
import { BlogRows } from "./blog-rows";

/*
 * The `/blog` island (BLG-064, BLG-065, OD-192): the chips and the paged list over every public row the page
 * prerendered (capped at 500). The rules are `blogListView`, shared with `GET /api/blog` (BLG-022): an unknown tag
 * shows All, an out-of-range page the last page, All keeps the pinned post first, a tag view is newest first.
 * The tag is `history: replace` and resets the page; the page is `history: push`. Newer/Older are real links to the
 * target URL, so they work without JavaScript as plain navigations to the prerendered page.
 */

const parsers = { tag: parseAsString, page: parseAsString };

function useListState() {
  const [state, setState] = useQueryStates(parsers, { shallow: true });
  return [state, setState] as const;
}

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
            onClick={() => onSelect?.(chip.slug)}
            className={chipClass(pressed)}
          >
            {chip.name}
          </button>
        );
      })}
    </div>
  );
}

/** The chips bound to `?tag=` (BLG-065): a direct load applies it, an unknown value shows All. */
export function BlogFilter({ tags }: { tags: BlogTag[] }) {
  const [state, setState] = useListState();
  const active = tags.some((tag) => tag.slug === state.tag) ? state.tag : null;
  return (
    <BlogFilterView
      tags={tags}
      active={active}
      // A new topic starts at page 1; browsing the chips adds no history entries.
      onSelect={(slug) => void setState({ tag: slug, page: null }, { history: "replace" })}
    />
  );
}

const pageLink =
  "data-[disabled=true]:pointer-events-none data-[disabled=true]:cursor-default data-[disabled=true]:opacity-50";

function PageLink({
  label,
  href,
  disabled,
  slot,
  onNavigate,
}: {
  label: string;
  href: string;
  disabled: boolean;
  slot: string;
  onNavigate?: (event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  return (
    <Button asChild variant="outline" className={pageLink}>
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

export type BlogListViewProps = {
  rows: BlogRowData[];
  tag: string | null;
  page: number | string | null;
  onPage?: (page: number) => void;
};

/**
 * The rows of one view and the pagination row (`2019:3115`): "← Newer", "Page N of M" (Mono/Small) and "Older" in a
 * `nav` labelled "Pagination", 20 above; hidden with one page.
 */
export function BlogListView({ rows, tag, page, onPage }: BlogListViewProps) {
  const view = blogListView(rows, { tag, page });
  const go = (target: number) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (!onPage || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    onPage(target);
  };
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
            href={blogListHref(view.tag, view.page + 1)}
            disabled={view.page >= view.pageCount}
            onNavigate={go(view.page + 1)}
          />
        </nav>
      ) : null}
    </div>
  );
}

export type BlogListProps = {
  posts: BlogRowData[];
};

/** The paged list bound to `?tag=` and `?page=` (BLG-065), `BLOG_PAGE_SIZE` (6) rows a page. */
export function BlogList({ posts }: BlogListProps) {
  const [state, setState] = useListState();
  return (
    <BlogListView
      rows={posts}
      tag={state.tag}
      page={state.page}
      onPage={(page) => {
        void setState({ page: page > 1 ? String(page) : null }, { history: "push" });
        document.getElementById("blog-page-title")?.scrollIntoView({ block: "start" });
      }}
    />
  );
}
