import { beforeAll, describe, expect, it, vi } from "vitest";
import type { AdminPostListItem, PublicPostEntry } from "../schemas/post";

vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: () => {},
  revalidatePath: () => {},
}));

const { readAdminNavCounts, collectOverviewData } = await import("@/features/admin-shell");
const { readSectionSummaries } = await import("@/features/sections");
const { buildSitemap, evaluateSeoRules } = await import("@/features/seo");
const { defaultSiteSettings } = await import("@/features/site-settings");
const {
  blogContentLine,
  blogCounts,
  blogNavCount,
  blogSitemapEntries,
  blogSummaryText,
  registerBlogHooks,
} = await import("../server/registrations");
const { BLOG_TITLE_LENGTH_RULE_ID, blogTitleLengthRule } = await import("../server/seo");
const { blogOverviewSource } = await import("../server/overview");

const NOW = new Date("2026-12-07T12:00:00.000Z");
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const ago = (ms: number) => new Date(NOW.getTime() - ms);
const ahead = (ms: number) => new Date(NOW.getTime() + ms);

let n = 0;
function item(overrides: Partial<AdminPostListItem> = {}): AdminPostListItem {
  n += 1;
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    slug: `post-${n}`,
    status: "published",
    title: `Post ${n}`,
    excerpt: "Excerpt.",
    tags: [],
    pinned: false,
    wordCount: 1000,
    readingMinutes: 5,
    publishedAt: ago(10 * DAY),
    scheduledAt: null,
    draftUpdatedAt: null,
    updatedAt: ago(10 * DAY),
    hasDraft: false,
    everPublished: true,
    version: 2,
    ...overrides,
  };
}

const draft = (overrides: Partial<AdminPostListItem> = {}) =>
  item({
    status: "draft",
    publishedAt: null,
    everPublished: false,
    hasDraft: true,
    draftUpdatedAt: ago(3 * HOUR),
    ...overrides,
  });

const scheduled = (at: Date, overrides: Partial<AdminPostListItem> = {}) =>
  item({
    status: "scheduled",
    scheduledAt: at,
    publishedAt: at,
    updatedAt: ago(DAY),
    ...overrides,
  });

/** The admin fixture as drawn: 5 published (the first pinned), 1 draft. */
const DRAWN = [
  item({ pinned: true }),
  item(),
  item(),
  item(),
  item(),
  draft({ title: "Zustand vs Redux for a booking flow" }),
];

function entry(overrides: Partial<PublicPostEntry> = {}): PublicPostEntry {
  return {
    slug: "post",
    title: "Post",
    excerpt: "Excerpt.",
    publishedAt: "2026-11-12T12:00:00.000Z",
    readingMinutes: 6,
    tags: [],
    cover: null,
    pinned: false,
    showOnHomepage: true,
    updatedAt: "2026-11-13T08:00:00.000Z",
    wordCount: 1100,
    ...overrides,
  };
}

/** Registers the hooks with stub reads only (no test may reach a database through a default read). */
function hooks(deps: Parameters<typeof registerBlogHooks>[0] = {}) {
  registerBlogHooks({
    readItems: async () => [],
    readPublished: async () => [],
    readSeoHeads: async () => [],
    ownerName: async () => "Alex Rivera",
    now: () => NOW,
    overview: { readItems: async () => [], now: () => NOW },
    ...deps,
  });
}

describe("blog counts, summary and nav count", () => {
  it("[BLG-077] the Sections summary reads 1 post or N posts over every post, drafts and scheduled included", () => {
    expect(blogSummaryText(blogCounts([item()], NOW))).toBe("1 post");
    expect(blogSummaryText(blogCounts(DRAWN, NOW))).toBe("6 posts");
    expect(blogSummaryText(blogCounts([...DRAWN, scheduled(ahead(DAY))], NOW))).toBe("7 posts");
    expect(blogSummaryText(blogCounts([], NOW))).toBe("0 posts");
  });

  it("[BLG-077] the Content line reads published and drafts, adding scheduled only when there is one", () => {
    expect(blogContentLine(blogCounts(DRAWN, NOW))).toBe("5 published · 1 draft");
    expect(blogContentLine(blogCounts([...DRAWN, draft()], NOW))).toBe("5 published · 2 drafts");
    expect(blogContentLine(blogCounts([...DRAWN, scheduled(ahead(DAY))], NOW))).toBe(
      "5 published · 1 draft · 1 scheduled",
    );
    expect(blogContentLine(blogCounts([item()], NOW))).toBe("1 published · 0 drafts");
  });

  it("[BLG-077] the nav count is the total with the Content line, left out with no post", () => {
    expect(blogNavCount(DRAWN, NOW)).toEqual({ count: 6, summary: "5 published · 1 draft" });
    expect(blogNavCount([], NOW)).toBeNull();
  });

  it("[BLG-077] counts classify through the visibility module: a due scheduled post counts as published", () => {
    const due = scheduled(ago(HOUR));
    const waiting = scheduled(ahead(HOUR));
    expect(blogCounts([due, waiting, draft()], NOW)).toEqual({
      total: 3,
      published: 1,
      scheduled: 1,
      drafts: 1,
    });
  });

  it("[BLG-055] the blog Sections summary is registered for the Sections rows (desktop and mobile)", async () => {
    hooks({ readItems: async () => DRAWN });
    expect((await readSectionSummaries()).blog).toEqual({ text: "6 posts" });
  });

  it("[BLG-077] the registered hooks feed the Sections summary and the admin nav count", async () => {
    hooks({ readItems: async () => [...DRAWN, scheduled(ahead(DAY))] });
    expect((await readSectionSummaries()).blog).toEqual({ text: "7 posts" });
    expect((await readAdminNavCounts())["/admin/blog"]).toEqual({
      count: 7,
      summary: "5 published · 1 draft · 1 scheduled",
    });
  });
});

describe("blog sitemap", () => {
  it("[BLG-078] lists /blog while a public post exists and each post with the published version's updatedAt", () => {
    expect(
      blogSitemapEntries([
        entry({ slug: "a", updatedAt: "2026-11-13T08:00:00.000Z" }),
        entry({ slug: "b", updatedAt: "2026-10-01T00:00:00.000Z" }),
      ]),
    ).toEqual([
      { path: "/blog" },
      { path: "/blog/a", lastModified: new Date("2026-11-13T08:00:00.000Z") },
      { path: "/blog/b", lastModified: new Date("2026-10-01T00:00:00.000Z") },
    ]);
    expect(blogSitemapEntries([])).toEqual([]);
  });

  it("[BLG-078] the registered sitemap source adds the blog URLs to /sitemap.xml", async () => {
    hooks({ readPublished: async () => [entry({ slug: "a" })] });
    const urls = (await buildSitemap("https://alex.example")).map((e) => e.url);
    expect(urls).toContain("https://alex.example/blog");
    expect(urls).toContain("https://alex.example/blog/a");
  });
});

describe("blog SEO rule", () => {
  const heads = [
    { id: "00000000-0000-4000-8000-0000000000a1", title: "Short title", metaTitle: "" },
    {
      id: "00000000-0000-4000-8000-0000000000a2",
      title: "Automating frontend work with Claude Code and MCP",
      metaTitle: "",
    },
    {
      id: "00000000-0000-4000-8000-0000000000a3",
      title: "A post whose own meta title is short",
      metaTitle: "Short meta",
    },
  ];

  it("[BLG-079] counts the effective meta title (Title · Full name) and names the first offender", () => {
    // 49 characters plus " · Alex Rivera" is 63, over 60 (the `2088:16732` example).
    expect(blogTitleLengthRule(heads, "Alex Rivera")).toEqual({
      id: BLOG_TITLE_LENGTH_RULE_ID,
      passed: false,
      severity: "warning",
      title: "1 blog title is longer than 60 characters",
      detail: "“Automating frontend work with Claude Code and MCP” gets cut off in results.",
      fixHref: "/admin/blog/00000000-0000-4000-8000-0000000000a2?focus=meta-title",
      fixLabel: "Shorten title",
    });
    expect(BLOG_TITLE_LENGTH_RULE_ID).toBe("blog-title-length");
  });

  it("[BLG-079] a set meta title wins, counts code points, and N offenders read in the plural", () => {
    const long = {
      id: "00000000-0000-4000-8000-0000000000b1",
      title: "x",
      metaTitle: "m".repeat(61),
    };
    const bengali = {
      id: "00000000-0000-4000-8000-0000000000b2",
      title: "ক".repeat(40),
      metaTitle: "",
    };
    // 40 Bengali code points + " · Alex Rivera" (14) = 54: not over 60.
    const outcome = blogTitleLengthRule([long, bengali, ...heads], "Alex Rivera");
    expect(outcome.title).toBe("2 blog titles are longer than 60 characters");
    expect(outcome.detail).toBe("“x” gets cut off in results.");
    expect(outcome.fixHref).toBe(`/admin/blog/${long.id}?focus=meta-title`);
    const passing = blogTitleLengthRule([heads[0]!, heads[2]!], "Alex Rivera");
    expect(passing.passed).toBe(true);
    expect(passing.severity).toBe("warning");
  });

  it("[BLG-079] the registered rule reads the public posts and the owner's name", async () => {
    hooks({ readSeoHeads: async () => heads });
    const { issues } = await evaluateSeoRules(defaultSiteSettings());
    expect(issues.find((issue) => issue.id === BLOG_TITLE_LENGTH_RULE_ID)).toMatchObject({
      severity: "warning",
      title: "1 blog title is longer than 60 characters",
    });
  });
});

describe("blog Overview source", () => {
  let source: ReturnType<typeof blogOverviewSource>;
  const live = item({ title: "Live with changes", hasDraft: true, draftUpdatedAt: ago(2 * HOUR) });
  const old = draft({ title: "Old idea", draftUpdatedAt: ago(40 * DAY) });
  const fresh = draft({
    title: "Zustand vs Redux for a booking flow",
    draftUpdatedAt: ago(3 * HOUR),
  });
  const waiting = scheduled(ahead(DAY), { title: "Coming soon", updatedAt: ago(5 * HOUR) });
  const due = scheduled(ago(HOUR), { title: "Just went out", updatedAt: ago(30 * HOUR) });
  const pinnedLive = item({
    title: "Pinned",
    pinned: true,
    updatedAt: ago(4 * DAY),
    publishedAt: ago(4 * DAY),
  });

  beforeAll(() => {
    source = blogOverviewSource({
      readItems: async () => [live, old, fresh, waiting, due, pinnedLive],
      now: () => NOW,
    });
  });

  it("[BLG-080] published items are the public posts; drafts are never-published drafts plus unpublished changes", async () => {
    // Public: live, due, pinnedLive. Drafts: old, fresh (drafts) + live (unpublished changes).
    expect(await source.stats?.()).toEqual({ publishedItems: 3, drafts: 3 });
  });

  it("[BLG-080] one attention row per draft edited in the last 30 days, with Continue to its editor", async () => {
    expect(await source.attention?.()).toEqual([
      {
        id: `blog-draft-${live.id}`,
        title: "Finish “Live with changes”",
        detail: "Draft · edited 2 hours ago",
        actionLabel: "Continue",
        href: `/admin/blog/${live.id}`,
        icon: "note-edit",
      },
      {
        id: `blog-draft-${fresh.id}`,
        title: "Finish “Zustand vs Redux for a booking flow”",
        detail: "Draft · edited 3 hours ago",
        actionLabel: "Continue",
        href: `/admin/blog/${fresh.id}`,
        icon: "note-edit",
      },
    ]);
  });

  it("[BLG-080] activity reads published, scheduled and saved a draft of, newest first, at most 5", async () => {
    const activity = (await source.activity?.()) ?? [];
    expect(activity.map((a) => `${a.actor} ${a.verb} ${a.subject} · ${a.relativeTime}`)).toEqual([
      "You published Just went out · 1 hour ago",
      "You saved a draft of Live with changes · 2 hours ago",
      "You saved a draft of Zustand vs Redux for a booking flow · 3 hours ago",
      "You scheduled Coming soon · 5 hours ago",
      "You published Pinned · 4 days ago",
    ]);
  });

  it("[BLG-080] the completeness rule First blog post pinned is met only by a public pinned post", async () => {
    expect(await source.checklist?.()).toEqual([
      {
        id: "blog-first-post-pinned",
        label: "First blog post pinned",
        done: true,
        href: "/admin/blog",
      },
    ]);
    const unpinned = blogOverviewSource({
      readItems: async () => [scheduled(ahead(DAY), { pinned: true }), item()],
      now: () => NOW,
    });
    expect((await unpinned.checklist?.())?.[0]?.done).toBe(false);
  });

  it("[BLG-080] the registered source reaches the Overview snapshot", async () => {
    hooks({ overview: { readItems: async () => DRAWN, now: () => NOW } });
    const snapshot = await collectOverviewData();
    expect(snapshot.checklist).toContainEqual(
      expect.objectContaining({ id: "blog-first-post-pinned", done: true }),
    );
    expect(snapshot.attention).toContainEqual(
      expect.objectContaining({ title: "Finish “Zustand vs Redux for a booking flow”" }),
    );
  });
});
