import { Pool } from "pg";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetTestDb } from "@/server/db/test-helpers";
import { testDbNotReadyReason } from "@/server/db/test-ready";
import type { RichTextDoc } from "@/shared/lib/rich-text/types";
import type { AdminPost, PostDraftInput } from "../schemas/post";

vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: () => {},
  revalidatePath: () => {},
}));

const testUrl = process.env.TEST_DATABASE_URL;
// The registered hooks read through `getDb()`: on the test branch it is the test database (never `.env.local`).
vi.mock("@/server/db/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/db/client")>();
  let db: ReturnType<typeof actual.createDb> | undefined;
  return {
    ...actual,
    getDb: () => {
      db ??= actual.createDb(process.env.TEST_DATABASE_URL!);
      return db.db;
    },
  };
});

async function notReadyReason(): Promise<string | undefined> {
  const base = await testDbNotReadyReason(testUrl);
  if (base) return base;
  const probe = new Pool({ connectionString: testUrl, max: 1, connectionTimeoutMillis: 5000 });
  try {
    await probe.query("select 1 from blog_post limit 1");
    return undefined;
  } catch {
    return "blog tables missing (run `pnpm db:migrate:test`)";
  } finally {
    await probe.end().catch(() => {});
  }
}

const notReady = await notReadyReason();
if (notReady) {
  const message = `Integration tests need a prepared test branch: ${notReady}`;
  if (process.env.CI) {
    it("[BLG-080] the test database is prepared in CI", () => {
      throw new Error(message);
    });
  } else {
    console.warn(`[skipped] ${message}`);
  }
}

const { getDb } = await import("@/server/db/client");
const { seed } = await import("@/server/db/seed");
// The barrel registers the default blog hooks (uncached admin reads, the cached public read) on the test database.
await import("../index");
const service = await import("../server/service");
const { collectOverviewData, readAdminNavCounts } = await import("@/features/admin-shell");
const { readSectionSummaries } = await import("@/features/sections");
const { buildSitemap, evaluateSeoRules } = await import("@/features/seo");
const { readSiteSettings } = await import("@/features/site-settings");

const MINUTE = 60_000;
const SITE = "https://alex.example";

const words = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(" ");
const doc = (text: string): RichTextDoc => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

function ok<T extends { ok: boolean }>(result: T): Extract<T, { ok: true }> {
  if (!result.ok) throw new Error(`expected ok, got ${JSON.stringify(result)}`);
  return result as Extract<T, { ok: true }>;
}

async function draftPost(overrides: Partial<PostDraftInput>): Promise<AdminPost> {
  const post = ok(await service.createPost()).post;
  return ok(
    await service.saveDraft(
      post.id,
      {
        ...post.editing,
        excerpt: "A short excerpt.",
        body: doc(words(20)),
        ...overrides,
      },
      post.version,
    ),
  ).post;
}

const publish = async (post: AdminPost) =>
  ok(await service.publishPost(post.id, post.version)).post;

/** A title that is over 60 characters by itself, so the SEO rule does not depend on the owner's name. */
const long = (name: string) =>
  `${name}: ${"a very long title about frontend work ".repeat(2).trim()}`;

describe.skipIf(Boolean(notReady))(
  "blog integrations on the test branch",
  { timeout: 120_000 },
  () => {
    const db = getDb();

    beforeEach(async () => {
      await resetTestDb();
      await seed(db);
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    afterAll(async () => {
      await (db.$client as Pool).end().catch(() => {});
    });

    it("[BLG-080] stats, attention rows, activity and the completeness rule come from real rows", async () => {
      const pinned = await publish(
        await draftPost({ title: "Pinned post", slug: "pinned-post", pinned: true }),
      );
      const live = await publish(await draftPost({ title: "Live post", slug: "live-post" }));
      ok(
        await service.saveDraft(
          live.id,
          { ...live.editing, title: "Live post, edited" },
          live.version,
        ),
      );
      const later = await draftPost({ title: "Later post", slug: "later-post" });
      ok(await service.schedulePost(later.id, new Date(Date.now() + 60 * MINUTE), later.version));
      await draftPost({ title: "Zustand vs Redux for a booking flow", slug: "zustand" });

      const snapshot = await collectOverviewData();
      const blogAttention = snapshot.attention.filter((row) => row.id.startsWith("blog-"));
      expect(blogAttention.map((row) => [row.title, row.detail, row.actionLabel])).toEqual([
        ["Finish “Zustand vs Redux for a booking flow”", "Draft · edited just now", "Continue"],
        ["Finish “Live post, edited”", "Draft · edited just now", "Continue"],
      ]);
      expect(blogAttention[1]?.href).toBe(`/admin/blog/${live.id}`);

      const blogActivity = snapshot.activity.filter((row) => row.id.startsWith("blog-"));
      expect(blogActivity.map((row) => `${row.verb} ${row.subject}`).sort()).toEqual([
        "published Live post, edited",
        "published Pinned post",
        "saved a draft of Live post, edited",
        "saved a draft of Zustand vs Redux for a booking flow",
        "scheduled Later post",
      ]);
      expect(snapshot.checklist).toContainEqual({
        id: "blog-first-post-pinned",
        label: "First blog post pinned",
        done: true,
        href: "/admin/blog",
      });
      // The pinned post is public: Published items 2 (pinned, live); Drafts 2 (the draft and the live edit).
      const { blogOverviewSource } = await import("../server/overview");
      expect(await blogOverviewSource().stats?.()).toEqual({ publishedItems: 2, drafts: 2 });
      expect(pinned.status).toBe("published");
    });

    it("[BLG-008] the sitemap, the SEO rule, the summary, the nav count and the Overview show a due scheduled post and never a draft, a future scheduled or a deleted post", async () => {
      const start = Date.now();
      await publish(await draftPost({ title: long("Live"), slug: "live" }));
      await draftPost({ title: long("Draft"), slug: "draft" });
      const later = await draftPost({ title: long("Later"), slug: "later" });
      ok(await service.schedulePost(later.id, new Date(start + 60 * MINUTE), later.version));
      const soon = await draftPost({ title: long("Soon"), slug: "soon", pinned: true });
      ok(await service.schedulePost(soon.id, new Date(start + 2 * MINUTE), soon.version));
      const gone = await publish(await draftPost({ title: long("Gone"), slug: "gone" }));
      ok(await service.deletePost(gone.id, gone.version));

      // The clock passes the schedule of "soon"; no write and no promotion happen in between.
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(start + 3 * MINUTE);

      const urls = (await buildSitemap(SITE)).map((entry) => entry.url);
      expect(urls.filter((url) => url.includes("/blog")).sort()).toEqual([
        `${SITE}/blog`,
        `${SITE}/blog/live`,
        `${SITE}/blog/soon`,
      ]);

      const { issues } = await evaluateSeoRules(await readSiteSettings(db));
      const rule = issues.find((issue) => issue.id === "blog-title-length");
      // Public order: "soon" is pinned, so it is the first offender.
      expect(rule).toMatchObject({
        title: "2 blog titles are longer than 60 characters",
        detail: `“${long("Soon")}” gets cut off in results.`,
        fixHref: `/admin/blog/${soon.id}?focus=meta-title`,
      });

      // Every post counts in the total; the due one counts as published, the later one as scheduled.
      expect((await readSectionSummaries()).blog).toEqual({ text: "4 posts" });
      expect((await readAdminNavCounts())["/admin/blog"]).toEqual({
        count: 4,
        summary: "2 published · 1 draft · 1 scheduled",
      });

      const { blogOverviewSource } = await import("../server/overview");
      const source = blogOverviewSource();
      expect(await source.stats?.()).toEqual({ publishedItems: 2, drafts: 1 });
      // "soon" is pinned and public now, so the completeness rule is met without a write.
      expect((await source.checklist?.())?.[0]?.done).toBe(true);
      const activity = (await source.activity?.()) ?? [];
      expect(activity.map((row) => `${row.verb} ${row.subject}`)).toEqual(
        expect.arrayContaining([`published ${long("Soon")}`, `scheduled ${long("Later")}`]),
      );
      expect(activity.map((row) => row.subject)).not.toContain(long("Gone"));
    });
  },
);
