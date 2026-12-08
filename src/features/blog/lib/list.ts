import { tagKey } from "../schemas/post";
import { paginate, tagSlug } from "./format";

/**
 * The `/blog` list rules (BLG-064, BLG-065), shared by the page island and `GET /api/blog` so both show the same
 * rows (BLG-022). Pure: the input is the public posts in site order (pinned first, then newest).
 */

/** Rows per `/blog` page (BLG-065). */
export const BLOG_PAGE_SIZE = 6;
/** Public posts the list carries at most (BLG-065, BLG-088). */
export const BLOG_LIST_MAX = 500;

export type BlogTag = { name: string; slug: string };

type Listed = { tags: readonly string[]; publishedAt: string; slug: string };

/**
 * The tag chips (BLG-064, OD-188): every tag of the given posts once (case-insensitive, spelled as the newest post
 * types it), most used first, then by name.
 */
export function postTags(posts: readonly Listed[]): BlogTag[] {
  const byKey = new Map<string, { name: string; count: number }>();
  for (const post of posts) {
    const seen = new Set<string>();
    for (const tag of post.tags) {
      const key = tagKey(tag);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const found = byKey.get(key);
      if (found) found.count += 1;
      else byKey.set(key, { name: tag.trim(), count: 1 });
    }
  }
  return [...byKey.values()]
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "en"))
    .map(({ name }) => ({ name, slug: tagSlug(name) }));
}

export type BlogListView<T> = {
  posts: T[];
  page: number;
  pageCount: number;
  tags: BlogTag[];
  /** The active chip's slug, or null for All (an unknown tag shows All). */
  tag: string | null;
};

const time = (value: string) => Date.parse(value);

/**
 * One `/blog` view (BLG-065): `tag` is a chip slug (unknown: All), `page` counts from 1 (not a number: 1; past the
 * end: the last page). All keeps the site order (the pinned post first on page 1); a tag view is newest first.
 */
export function blogListView<T extends Listed>(
  all: readonly T[],
  query: { tag?: string | null; page?: string | number | null },
): BlogListView<T> {
  const posts = all.slice(0, BLOG_LIST_MAX);
  const tags = postTags(posts);
  const active = tags.find((tag) => tag.slug === query.tag) ?? null;
  const shown = active
    ? posts
        .filter((post) => post.tags.some((tag) => tagSlug(tag) === active.slug))
        .sort(
          (a, b) =>
            time(b.publishedAt) - time(a.publishedAt) ||
            (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0),
        )
    : posts;
  const page = paginate(shown, Number(query.page ?? 1), BLOG_PAGE_SIZE);
  return {
    posts: page.items,
    page: page.page,
    pageCount: page.pageCount,
    tags,
    tag: active?.slug ?? null,
  };
}
