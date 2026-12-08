import type { ImageSource } from "@/shared/lib/image-source";
import type { PublicPostListItem } from "../schemas/post";
import { formatPostDate, readingLabel } from "./format";

/**
 * One public row as the home section, `/blog` and More posts render it (BLG-062, BLG-063): the shared `BlogPostRow`
 * props plus what the list island filters and pages by (`publishedAt`, `tags`). Dates are formatted on the server in
 * the site time zone (OD-189), so the browser never shows another zone. Pure and client-safe.
 */
export type BlogRowData = {
  slug: string;
  title: string;
  excerpt: string;
  /** "Nov 12, 2026" in the site time zone. */
  date: string;
  /** "6 min read". */
  readTime: string;
  publishedAt: string;
  tags: string[];
  /** The cover's `-w480` variant for the hover preview (BLG-063); null without a cover. */
  thumbnail: ImageSource | null;
};

/** The hover preview source (BLG-063): the smallest cover variant (`-w480`), decorative. */
function thumbnailOf(post: Pick<PublicPostListItem, "cover">): ImageSource | null {
  const cover = post.cover;
  if (!cover) return null;
  const small = [...cover.variants].sort((a, b) => a.width - b.width)[0];
  if (!small) return null;
  return { src: small.url, width: small.width, height: small.height, alt: "" };
}

export function toBlogRow(post: PublicPostListItem, zone: string): BlogRowData {
  return {
    slug: post.slug,
    title: post.title,
    excerpt: post.excerpt,
    date: formatPostDate(post.publishedAt, zone),
    readTime: readingLabel(post.readingMinutes),
    publishedAt: post.publishedAt,
    tags: [...post.tags],
    thumbnail: thumbnailOf(post),
  };
}

/** The post page URL of a row (BLG-062). */
export const postHref = (slug: string): string => `/blog/${encodeURIComponent(slug)}`;
