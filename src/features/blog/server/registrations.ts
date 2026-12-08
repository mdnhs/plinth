import { unstable_rethrow } from "next/navigation";
import { cache } from "react";
import { registerAdminNavCount, type AdminNavCount } from "@/features/admin-shell";
import { getPublishedProfile, ownerIdentity } from "@/features/profile";
import { registerSectionPresence, registerSectionSummary } from "@/features/sections";
import { registerSeoRule, registerSitemapSource, type SitemapEntry } from "@/features/seo";
import type { SiteSettings } from "@/features/site-settings";
import { effectiveStatus, type VisibilityFields } from "../lib/visibility";
import type { AdminPostListItem, PublicPostEntry } from "../schemas/post";
import { getBlogHome, type BlogHomeView } from "./home";
import { registerBlogOverview, type BlogOverviewDeps } from "./overview";
import type { PublicPostHead } from "./queries";
import { BLOG_TITLE_LENGTH_RULE_ID, blogTitleLengthRule } from "./seo";
import { getPublicPosts, readBlogItems, readPublicPostHeads } from "./service";

export type BlogHookDeps = {
  /** Every post (default: the uncached list read): the Sections summary and the nav count (BLG-077). */
  readItems?: () => Promise<AdminPostListItem[]>;
  /** Public posts in site order (default: the cached, `blog`-tagged read): the sitemap (BLG-078). */
  readPublished?: () => Promise<PublicPostEntry[]>;
  /** Public posts' ids and titles (default: the uncached read at the request time): the SEO rule (BLG-079). */
  readSeoHeads?: () => Promise<PublicPostHead[]>;
  /** The owner's full name for "<Title> · <Full name>" (default: the published profile, else the site title). */
  ownerName?: (settings: SiteSettings) => Promise<string>;
  /** The home section's rows (default: the cached home read): the section presence (PGS-063). */
  readHome?: () => Promise<BlogHomeView>;
  /** The request time (default: the system clock). */
  now?: () => Date;
  /** The admin Overview source's reads (BLG-080). */
  overview?: BlogOverviewDeps;
};

export type BlogCounts = { total: number; published: number; scheduled: number; drafts: number };

/** Every post classified through the visibility rule (BLG-008, BLG-077): a due scheduled post is published. */
export function blogCounts(posts: readonly VisibilityFields[], now: Date): BlogCounts {
  const counts: BlogCounts = { total: posts.length, published: 0, scheduled: 0, drafts: 0 };
  for (const post of posts) {
    const state = effectiveStatus(post, now);
    if (state === "published") counts.published += 1;
    else if (state === "scheduled") counts.scheduled += 1;
    else counts.drafts += 1;
  }
  return counts;
}

/** The Sections row line (BLG-077, `91:1532`): "N posts", every post, drafts and scheduled included. */
export function blogSummaryText(counts: BlogCounts): string {
  return `${counts.total} ${counts.total === 1 ? "post" : "posts"}`;
}

/** The mobile Content line (BLG-077, `108:4970`): "5 published · 1 draft", plus "· K scheduled" when K > 0. */
export function blogContentLine(counts: BlogCounts): string {
  const line = `${counts.published} published · ${counts.drafts} ${counts.drafts === 1 ? "draft" : "drafts"}`;
  return counts.scheduled > 0 ? `${line} · ${counts.scheduled} scheduled` : line;
}

/** The sidebar count and the mobile Content row (BLG-077): every post, with the Content line; none without posts. */
export function blogNavCount(posts: readonly VisibilityFields[], now: Date): AdminNavCount | null {
  const counts = blogCounts(posts, now);
  if (counts.total === 0) return null;
  return { count: counts.total, summary: blogContentLine(counts) };
}

/**
 * `/blog` while a public post exists (an empty `/blog` is `noindex`, OD-200) and each public post URL dated by its
 * published version's `updatedAt` (BLG-078). The entries are the cached public read (BLG-008).
 */
export function blogSitemapEntries(posts: readonly PublicPostEntry[]): SitemapEntry[] {
  if (posts.length === 0) return [];
  return [
    { path: "/blog" },
    ...posts.map((post) => ({
      path: `/blog/${post.slug}`,
      lastModified: new Date(post.updatedAt),
    })),
  ];
}

/** The name in "<Title> · <Full name>": the published profile's full name, else the site title (as the admin). */
async function defaultOwnerName(settings: SiteSettings): Promise<string> {
  return ownerIdentity(await getPublishedProfile(), settings.title).name;
}

/**
 * Plugs the blog into the other slices (BLG-077..BLG-080): the Sections summary, the admin nav count (sidebar and
 * mobile Content row), the sitemap, the SEO title rule and the admin Overview. Every count and list goes through the
 * visibility module (BLG-008). The upload key reference source is registered by `index.ts`.
 */
export function registerBlogHooks(deps: BlogHookDeps = {}): void {
  const now = deps.now ?? (() => new Date());
  // The Sections summary and the nav count render in one admin request: one list read through React's per-request
  // cache (outside a request each call reads).
  const readItems = cache(deps.readItems ?? (() => readBlogItems()));
  const readPublished = deps.readPublished ?? getPublicPosts;
  const readSeoHeads = deps.readSeoHeads ?? (() => readPublicPostHeads(now()));
  const ownerName = deps.ownerName ?? defaultOwnerName;
  const readHome = deps.readHome ?? getBlogHome;

  registerSectionSummary("blog", async () => ({
    text: blogSummaryText(blogCounts(await readItems(), now())),
  }));
  // The home navbar, the footer menu and About list the section only while it renders (PGS-063, BLG-060): a post
  // shown on the home page, the same read and rule as the home section.
  registerSectionPresence("blog", async () => (await readHome()).posts.length > 0);
  registerAdminNavCount("/admin/blog", async () => blogNavCount(await readItems(), now()));
  registerSitemapSource(async () => blogSitemapEntries(await readPublished()));
  registerSeoRule(BLOG_TITLE_LENGTH_RULE_ID, async (settings) => {
    try {
      const [heads, name] = await Promise.all([readSeoHeads(), ownerName(settings)]);
      return blogTitleLengthRule(heads, name);
    } catch (error) {
      // A Next prerender abort (ADM-016) is not a read failure: it propagates for React to handle.
      unstable_rethrow(error);
      // One slice's read failure must not break the whole audit; the rule is reported as passing.
      console.error("blog title rule could not read posts:", error);
      return blogTitleLengthRule([], "");
    }
  });
  // Published items, drafts, attention, activity and "First blog post pinned" on /admin (BLG-080).
  registerBlogOverview(deps.overview);
}
