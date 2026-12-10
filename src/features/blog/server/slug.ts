import { BLOG_LIMITS } from "../schemas/post";

/** The slug of a title with no ASCII letter or digit (BLG-010). */
export const SLUG_FALLBACK = "post";
/** The placeholder slug of a new, untitled post (BLG-003). */
export const UNTITLED_SLUG = "untitled";

/** `Café Nova, Inc.` gives `cafe-nova-inc`: lowercase ASCII words joined by single hyphens (BLG-010). */
function baseSlug(title: string): string {
  const slug = title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!slug) return SLUG_FALLBACK;
  // Reserved for the list page's share image route (see postSlugSchema).
  return /^opengraph-image(?:-|$)/.test(slug) ? `${SLUG_FALLBACK}-${slug}` : slug;
}

function truncate(slug: string, max: number): string {
  return slug.slice(0, max).replace(/-+$/g, "") || SLUG_FALLBACK;
}

/**
 * A slug generated from a post title (BLG-010, OD-195: every word kept), unique among `taken` (live, draft and old
 * slugs): the first collision gets `-2`, then `-3`, and the result never exceeds 80 characters. A title with no
 * ASCII letter or digit (a Bengali title) gives `post`.
 */
export function generateSlug(title: string, taken: ReadonlySet<string>): string {
  const base = truncate(baseSlug(title), BLOG_LIMITS.slug);
  if (!taken.has(base)) return base;
  for (let n = 2; ; n += 1) {
    const suffix = `-${n}`;
    const candidate = `${truncate(base, BLOG_LIMITS.slug - suffix.length)}${suffix}`;
    if (!taken.has(candidate)) return candidate;
  }
}
