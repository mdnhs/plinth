/**
 * The one set of public visibility rules for blog posts (BLG-008, OD-189). Cached reads, the API, the home section,
 * the navbar link, `/blog`, the post page, More posts, the proxy decision, the sitemap, the SEO rule, the JSON-LD and
 * the counts all go through these pure functions with an injected `now`.
 *
 * A post is public when its status is `published`, or `scheduled` with `scheduledAt <= now`: a scheduled post
 * appears at its time without any write.
 */
export type VisibilityFields = { status: string; scheduledAt: Date | string | null };

const time = (value: Date | string): number =>
  value instanceof Date ? value.getTime() : Date.parse(value);

export function isPublic(post: VisibilityFields, now: Date): boolean {
  if (post.status === "published") return true;
  if (post.status !== "scheduled" || post.scheduledAt === null) return false;
  return time(post.scheduledAt) <= now.getTime();
}

/**
 * What a post is at `now` for the counts (BLG-077, BLG-080): `published` when public (a due scheduled post
 * included, before any promotion), `scheduled` while its time is ahead, else `draft`.
 */
export function effectiveStatus(
  post: VisibilityFields,
  now: Date,
): "published" | "scheduled" | "draft" {
  if (isPublic(post, now)) return "published";
  return post.status === "scheduled" ? "scheduled" : "draft";
}

/** The earliest scheduled time still ahead of `now`, or null when no post is waiting. */
export function nextDueAt(posts: readonly VisibilityFields[], now: Date): Date | null {
  let next: number | null = null;
  for (const post of posts) {
    if (post.status !== "scheduled" || post.scheduledAt === null) continue;
    const at = time(post.scheduledAt);
    if (at > now.getTime() && (next === null || at < next)) next = at;
  }
  return next === null ? null : new Date(next);
}

type Ordered = VisibilityFields & {
  id: string;
  pinned: boolean;
  publishedAt: Date | string | null;
};

/**
 * The public posts in site order (BLG-002, BLG-012): the pinned one first, then `publishedAt` newest first, then
 * `id`. Drafts and posts scheduled after `now` are left out.
 */
export function publicPosts<T extends Ordered>(rows: readonly T[], now: Date): T[] {
  const at = (row: T) => (row.publishedAt === null ? 0 : time(row.publishedAt));
  return rows
    .filter((row) => isPublic(row, now))
    .sort(
      (a, b) =>
        Number(b.pinned) - Number(a.pinned) ||
        at(b) - at(a) ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
}

/** Revalidate bounds of a cached blog read while a post is waiting (BLG-008): at least 60 s, at most 15 min. */
export const BLOG_CACHE_MIN_SECONDS = 60;
export const BLOG_CACHE_MAX_SECONDS = 900;

export type BlogCacheLife = "max" | { stale: number; revalidate: number; expire: number };

/**
 * The `cacheLife` of a cached blog read (BLG-008, OD-189). With no scheduled post ahead, `"max"`: the `blog` tag
 * refreshes it on every public-affecting write. Otherwise it revalidates after the seconds until the next due time,
 * clamped to 60..900, so a scheduled post shows within about a minute of its time (each re-read shortens the next
 * wait). `expire` stays long so `/` and `/blog` remain prerendered (a short expire would make them dynamic).
 */
export function blogCacheLife(posts: readonly VisibilityFields[], now: Date): BlogCacheLife {
  const due = nextDueAt(posts, now);
  if (!due) return "max";
  const seconds = Math.ceil((due.getTime() - now.getTime()) / 1000);
  const revalidate = Math.min(BLOG_CACHE_MAX_SECONDS, Math.max(BLOG_CACHE_MIN_SECONDS, seconds));
  return { stale: BLOG_CACHE_MIN_SECONDS, revalidate, expire: 60 * 60 * 24 * 365 };
}

/** The bounds of a schedule (BLG-006): at least 1 minute and at most 1 year after `now`; null when `at` is fine. */
export function scheduleIssue(at: Date, now: Date): string | null {
  if (at.getTime() < now.getTime() + 60_000) return "Choose a time at least 1 minute ahead";
  const limit = new Date(now);
  limit.setUTCFullYear(limit.getUTCFullYear() + 1);
  if (at.getTime() > limit.getTime()) return "Choose a time within the next year";
  return null;
}
