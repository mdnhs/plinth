// client: the active tag chip and the page live in the ?tag= / ?page= URL state (nuqs) over the prerendered rows.
"use client";

import { parseAsString, useQueryStates } from "nuqs";
import type { BlogTag } from "../../lib/list";
import type { BlogRowData } from "../../lib/row";
import { BlogFilterView, BlogListContent } from "./blog-list-view";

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

export type BlogListProps = {
  posts: BlogRowData[];
};

/** The paged list bound to `?tag=` and `?page=` (BLG-065), `BLOG_PAGE_SIZE` (6) rows a page. */
export function BlogList({ posts }: BlogListProps) {
  const [state, setState] = useListState();
  return (
    <BlogListContent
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
