import { tagKey } from "../schemas/post";

/**
 * Which public posts each surface shows (BLG-012, BLG-070, OD-193, OD-199). Every input is the public list in site
 * order (`publicPosts`: pinned first, then newest), so drafts and posts scheduled ahead never reach these.
 */
type Selectable = {
  slug: string;
  pinned: boolean;
  showOnHomepage: boolean;
  publishedAt: Date | string;
  tags: readonly string[];
};

/** At most this many posts in the home section (BLG-012). */
export const HOME_POSTS_MAX = 3;
/** At most this many posts under "More posts" (BLG-070). */
export const MORE_POSTS_MAX = 2;

const time = (value: Date | string) =>
  value instanceof Date ? value.getTime() : Date.parse(value);
const newestFirst = <T extends Selectable>(a: T, b: T) => time(b.publishedAt) - time(a.publishedAt);

/**
 * The home section (BLG-012): posts with Show on homepage, the pinned one first (only when it has the switch on),
 * then the newest; at most 3.
 */
export function homeSelection<T extends Selectable>(posts: readonly T[]): T[] {
  const shown = posts.filter((post) => post.showOnHomepage);
  const pinned = shown.filter((post) => post.pinned);
  const rest = shown.filter((post) => !post.pinned).sort(newestFirst);
  return [...pinned, ...rest].slice(0, HOME_POSTS_MAX);
}

/**
 * "More posts" under a post (BLG-070, OD-199): up to 2 other public posts, first those sharing the post's first tag
 * (newest first), then the newest others. Empty when no other post exists.
 */
export function morePosts<T extends Selectable>(
  post: Pick<Selectable, "slug" | "tags">,
  posts: readonly T[],
): T[] {
  const others = posts.filter((other) => other.slug !== post.slug).sort(newestFirst);
  const topic = post.tags[0] ? tagKey(post.tags[0]) : null;
  const sharing = topic
    ? others.filter((other) => other.tags.some((t) => tagKey(t) === topic))
    : [];
  const rest = others.filter((other) => !sharing.includes(other));
  return [...sharing, ...rest].slice(0, MORE_POSTS_MAX);
}

/**
 * More posts for the admin preview (BLG-044): as `morePosts`, but the post is left out under every slug it has, its
 * draft slug and its live slug, so a published post whose draft renames it never lists its own live version.
 */
export function previewMorePosts<T extends Selectable>(
  post: { slugs: readonly string[]; tags: readonly string[] },
  posts: readonly T[],
): T[] {
  const own = new Set(post.slugs.filter(Boolean));
  const others = posts.filter((other) => !own.has(other.slug));
  return morePosts({ slug: post.slugs[0] ?? "", tags: post.tags }, others);
}
