import { mediaUrl } from "@/shared/lib/rich-text/media";
import { EMPTY_RICH_TEXT } from "@/shared/lib/rich-text/normalize";
import type { RichTextDoc } from "@/shared/lib/rich-text/types";
import { blogListView, type BlogTag } from "../lib/list";
import type {
  PublicPost,
  PublicPostDetail,
  PublicPostEntry,
  PublicPostListItem,
} from "../schemas/post";

/**
 * The public API payloads (BLG-021): allow-lists of the cached server entries. No database id, version, status,
 * draft, `updatedAt`, `wordCount`, `scheduledAt` or upload key; media are public URLs.
 */

/** One list row (an allow-list: a field added to the server entry later never reaches the API by accident). */
export function toPublicListItem(post: PublicPostEntry): PublicPostListItem {
  return {
    slug: post.slug,
    title: post.title,
    excerpt: post.excerpt,
    publishedAt: post.publishedAt,
    readingMinutes: post.readingMinutes,
    tags: [...post.tags],
    cover: post.cover
      ? {
          url: post.cover.url,
          variants: post.cover.variants.map(({ url, width, height }) => ({ url, width, height })),
        }
      : null,
    pinned: post.pinned,
    showOnHomepage: post.showOnHomepage,
  };
}

/** Rewrites each body image `src` (an upload key) to its public URL; an image without one is left out (RTE-004). */
export function resolveBodyImages(doc: RichTextDoc, base: string | null): RichTextDoc {
  const walk = (node: unknown): unknown => {
    if (!node || typeof node !== "object") return node;
    const record = node as { type?: unknown; attrs?: Record<string, unknown>; content?: unknown };
    if (record.type === "image") {
      const src = typeof record.attrs?.src === "string" ? mediaUrl(base, record.attrs.src) : null;
      return src ? { ...record, attrs: { ...record.attrs, src } } : null;
    }
    if (!Array.isArray(record.content)) return record;
    return { ...record, content: record.content.map(walk).filter((child) => child !== null) };
  };
  const resolved = walk(doc) as RichTextDoc;
  return resolved.content.length > 0 ? resolved : structuredClone(EMPTY_RICH_TEXT);
}

/** One post page's payload (BLG-021): the list row, the body with public image URLs and the SEO fields. */
export function toPublicPost(post: PublicPostDetail): PublicPost {
  return {
    ...toPublicListItem(post),
    body: resolveBodyImages(post.body, post.mediaBaseUrl),
    coverAlt: post.coverAlt,
    metaTitle: post.metaTitle,
    metaDescription: post.metaDescription,
    ogImage: post.ogImage,
  };
}

export type BlogListPayload = {
  posts: PublicPostListItem[];
  page: number;
  pageCount: number;
  tags: BlogTag[];
};

/** `GET /api/blog` (BLG-021, BLG-065): exactly the rows `/blog` shows for the same `?tag=` and `?page=`. */
export function blogListPayload(
  posts: readonly PublicPostEntry[],
  query: { tag?: string | null; page?: string | null },
): BlogListPayload {
  const view = blogListView(posts, query);
  return {
    posts: view.posts.map(toPublicListItem),
    page: view.page,
    pageCount: view.pageCount,
    tags: view.tags,
  };
}
