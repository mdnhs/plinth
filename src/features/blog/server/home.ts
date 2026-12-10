import { cacheTag } from "next/cache";
import { getSiteTimeZone } from "@/features/site-settings";
import { cacheTags } from "@/server/cache";
import { blogListView, postTags, BLOG_LIST_MAX, type BlogTag } from "../lib/list";
import { toBlogRow, type BlogRowData } from "../lib/row";
import { homeSelection, morePosts, previewMorePosts } from "../lib/selection";
import type { PublicPostDetail, PublicPostEntry } from "../schemas/post";
import { getPublicPosts, resolvePostSlug } from "./service";

/*
 * The public page reads (BLG-060, BLG-064, BLG-068, BLG-070, BLG-088): every one is a tagged cached read built on
 * `getPublicPosts` / `resolvePostSlug`, whose time-aware `cacheLife` (BLG-008) the outer cache entries inherit, so a
 * scheduled post shows on `/`, `/blog` and its page within about a minute of its time without a write.
 */

export type BlogHomeView = { posts: BlogRowData[] };

/**
 * The home section's rows (BLG-060, BLG-012): Show on homepage, the pinned one first, then the newest, at most 3;
 * dates in the site time zone. Tagged `blog`, `site-settings` (time zone, media base) and `profile`.
 */
export async function getBlogHome(): Promise<BlogHomeView> {
  "use cache";
  cacheTag(cacheTags.blog, cacheTags.siteSettings, cacheTags.profile);
  const [posts, zone] = await Promise.all([getPublicPosts(), getSiteTimeZone()]);
  return { posts: homeSelection(posts).map((post) => toBlogRow(post, zone)) };
}

export type BlogListPageView = {
  /** Every public post's row in site order (pinned first, then newest), capped at 500 (BLG-065, BLG-088). */
  rows: BlogRowData[];
  tags: BlogTag[];
  /** Page 1 of All, for the `Blog` JSON-LD (BLG-076). */
  firstPage: PublicPostEntry[];
};

/** `/blog` (BLG-064, BLG-065): the island's rows and chips; the page filters and pages them in the browser. */
export async function getBlogListPage(): Promise<BlogListPageView> {
  "use cache";
  cacheTag(cacheTags.blog, cacheTags.siteSettings);
  const [all, zone] = await Promise.all([getPublicPosts(), getSiteTimeZone()]);
  const posts = all.slice(0, BLOG_LIST_MAX);
  return {
    rows: posts.map((post) => toBlogRow(post, zone)),
    tags: postTags(posts),
    firstPage: blogListView(posts, {}).posts,
  };
}

export type BlogPostView =
  | { kind: "post"; post: PublicPostDetail; more: BlogRowData[]; zone: string }
  | { kind: "redirect"; to: string }
  | { kind: "missing" };

/**
 * A post page (BLG-068, BLG-070): the live post at the current time, its More posts rows and the site zone; an old
 * slug is a redirect, anything else missing (the proxy answers both first; this is the page's backstop).
 */
export async function getBlogPostView(slug: string): Promise<BlogPostView> {
  "use cache";
  cacheTag(cacheTags.blog, cacheTags.siteSettings);
  const [resolution, all, zone] = await Promise.all([
    resolvePostSlug(slug),
    getPublicPosts(),
    getSiteTimeZone(),
  ]);
  if (resolution.status === "redirect") return { kind: "redirect", to: resolution.slug };
  if (resolution.status === "missing") return { kind: "missing" };
  const post = resolution.post;
  return {
    kind: "post",
    post,
    more: morePosts(post, all).map((other) => toBlogRow(other, zone)),
    zone,
  };
}

/** The slugs of the public posts, for `generateStaticParams` (BLG-071). */
export async function getBlogPostSlugs(): Promise<string[]> {
  return (await getPublicPosts()).map((post) => post.slug);
}

/**
 * The More posts rows the admin preview shows (BLG-044): the post is left out under its draft and its live slug.
 */
export async function getMorePostRows(post: {
  slugs: readonly string[];
  tags: readonly string[];
}): Promise<BlogRowData[]> {
  const [all, zone] = await Promise.all([getPublicPosts(), getSiteTimeZone()]);
  return previewMorePosts(post, all).map((other) => toBlogRow(other, zone));
}
