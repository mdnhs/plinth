import { eq, sql } from "drizzle-orm";
import { Pool } from "pg";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeStorage } from "@/features/storage/testing";
import { blogPost, blogPostSlugRedirect, experience, homepageLayout } from "@/server/db/schema";
import { seed } from "@/server/db/seed";
import { SAMPLE_BLOG_POSTS, SAMPLE_BLOG_SECTION, seedSample } from "@/server/db/seed-sample";
import { resetTestDb } from "@/server/db/test-helpers";
import { testDbNotReadyReason } from "@/server/db/test-ready";
import type { RichTextDoc } from "@/shared/lib/rich-text/types";
import type { AdminPost, PostDraftInput } from "../schemas/post";

const revalidatedTags: string[] = [];
const revalidatedPaths: string[] = [];
const cacheTagCalls: string[][] = [];
const cacheLifeCalls: unknown[] = [];
vi.mock("next/cache", () => ({
  cacheTag: (...tags: string[]) => {
    cacheTagCalls.push(tags);
  },
  cacheLife: (life: unknown) => {
    cacheLifeCalls.push(life);
  },
  revalidateTag: (tag: string) => {
    revalidatedTags.push(tag);
  },
  revalidatePath: (path: string) => {
    revalidatedPaths.push(path);
  },
}));

const testUrl = process.env.TEST_DATABASE_URL;
// The service reads `getDb()`; on the test branch it is the test database (never `.env.local`).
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
    await probe.query("select 1 from blog_post_slug_redirect limit 1");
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
    it("[BLG-001] the test database is prepared in CI", () => {
      throw new Error(message);
    });
  } else {
    console.warn(`[skipped] ${message}`);
  }
}

const { getDb } = await import("@/server/db/client");
// The feature entry points register their upload key reference sources.
await import("@/features/profile");
await import("@/features/experience");
const projectsFeature = await import("@/features/projects");
await import("@/features/education");
await import("@/features/tech-stack");
await import("@/features/pages");
await import("@/features/testimonials");
await import("../index");
const service = await import("../server/service");
const { readPublicPosts, readPostSlug } = await import("../server/queries");
const { emptyPostSnapshot } = await import("../schemas/post");
const { homeSelection } = await import("../lib/selection");
const { isUploadKeyReferencedAnywhere } = await import("@/features/storage");

const MINUTE = 60_000;
const now = () => new Date();
const later = (ms: number) => new Date(Date.now() + ms);

let seq = 0;
const key = (suffix = "-w1600") => {
  seq += 1;
  return `uploads/2026/00000000-0000-4000-8000-${String(seq).padStart(12, "0")}${suffix}.webp`;
};

const words = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(" ");
const doc = (text: string, images: string[] = []): RichTextDoc => ({
  type: "doc",
  content: [
    { type: "paragraph", content: [{ type: "text", text }] },
    ...images.map((src) => ({
      type: "image" as const,
      attrs: { src, alt: "x", width: 10, height: 10, decorative: false },
    })),
  ],
});

function input(post: AdminPost, overrides: Partial<PostDraftInput> = {}): PostDraftInput {
  return {
    ...post.editing,
    title: "Hello world",
    excerpt: "A short excerpt.",
    body: doc(words(12)),
    slug:
      post.editing.slug === "untitled" || post.editing.slug.startsWith("untitled-")
        ? "hello-world"
        : post.editing.slug,
    ...overrides,
  };
}

function ok<T extends { ok: boolean }>(result: T): Extract<T, { ok: true }> {
  if (!result.ok) throw new Error(`expected ok, got ${JSON.stringify(result)}`);
  return result as Extract<T, { ok: true }>;
}

const create = async () => ok(await service.createPost()).post;

/** Creates a post and saves a draft of it. */
async function draftPost(overrides: Partial<PostDraftInput> = {}): Promise<AdminPost> {
  const post = await create();
  return ok(await service.saveDraft(post.id, input(post, overrides), post.version)).post;
}

/** Creates, saves and publishes a post. */
async function published(
  overrides: Partial<PostDraftInput> = {},
  deps: Parameters<typeof service.publishPost>[3] = {},
): Promise<AdminPost> {
  const post = await draftPost(overrides);
  return ok(await service.publishPost(post.id, post.version, now(), deps)).post;
}

const row = async (id: string) =>
  (await getDb().select().from(blogPost).where(eq(blogPost.id, id)))[0];

describe.skipIf(Boolean(notReady))("blog data and service", { timeout: 120_000 }, () => {
  const db = getDb();

  beforeEach(async () => {
    await resetTestDb();
    revalidatedTags.length = 0;
    revalidatedPaths.length = 0;
    cacheTagCalls.length = 0;
    cacheLifeCalls.length = 0;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  afterAll(async () => {
    await (db.$client as Pool).end().catch(() => {});
  });

  it("[BLG-001] the tables hold one post per row with unique slugs, a status check, cascading redirects and the indexes", async () => {
    const post = await create();
    const created = await row(post.id);
    expect(created).toMatchObject({
      status: "draft",
      title: "",
      excerpt: "",
      tags: [],
      pinned: false,
      showOnHomepage: true,
      coverKey: null,
      coverVariants: [],
      draft: null,
      version: 1,
      publishedAt: null,
      scheduledAt: null,
    });
    await expect(
      db.insert(blogPost).values({ slug: created!.slug, body: emptyPostSnapshot().body }),
    ).rejects.toThrow();
    await expect(
      db.execute(sql`insert into blog_post (slug, status, body) values ('x', 'live', '{}'::jsonb)`),
    ).rejects.toThrow();
    await expect(
      db.execute(
        sql`insert into blog_post (slug, status, body) values ('y', 'scheduled', '{}'::jsonb)`,
      ),
    ).rejects.toThrow();
    await db.insert(blogPostSlugRedirect).values({ oldSlug: "old", postId: post.id });
    await db.delete(blogPost).where(eq(blogPost.id, post.id));
    expect(await db.select().from(blogPostSlugRedirect)).toEqual([]);
    const indexes = await db.execute<{ indexname: string; indexdef: string }>(
      sql`select indexname, indexdef from pg_indexes where tablename = 'blog_post' order by indexname`,
    );
    const def = (name: string) => indexes.rows.find((r) => r.indexname === name)?.indexdef ?? "";
    expect(def("blog_post_single_pin_idx")).toMatch(/UNIQUE INDEX .* \(pinned\) WHERE pinned/);
    expect(def("blog_post_tags_idx")).toContain("USING gin (tags)");
    expect(def("blog_post_status_published_idx")).toContain("(status, published_at DESC");
  });

  it("[BLG-001] the pin index refuses a second pinned row", async () => {
    const body = emptyPostSnapshot().body;
    await db.insert(blogPost).values({ slug: "a", body, pinned: true });
    await expect(db.insert(blogPost).values({ slug: "b", body, pinned: true })).rejects.toThrow();
    await db.insert(blogPost).values({ slug: "c", body, pinned: false });
    expect((await db.select().from(blogPost)).filter((r) => r.pinned)).toHaveLength(1);
  });

  it("[BLG-002] the cached list is tagged blog and returns only public posts, pinned first then newest, as the allow-listed shape", async () => {
    const pinned = await published({
      title: "Pinned",
      slug: "pinned",
      pinned: true,
      tags: ["React"],
    });
    await getDb()
      .update(blogPost)
      .set({ publishedAt: new Date("2026-01-01T00:00:00Z") })
      .where(eq(blogPost.id, pinned.id));
    const newer = await published({ title: "Newer", slug: "newer" });
    await published({ title: "Newest", slug: "newest" });
    await draftPost({ title: "Draft", slug: "draft" });
    // A published post with an unsaved-to-site draft: the draft value never leaks.
    ok(
      await service.saveDraft(
        newer.id,
        input(newer, { title: "Secret draft title" }),
        newer.version,
      ),
    );
    revalidatedTags.length = 0;
    const posts = await service.getPublicPosts();
    expect(cacheTagCalls.flat()).toContain("blog");
    expect(posts.map((p) => p.slug)).toEqual(["pinned", "newest", "newer"]);
    expect(Object.keys(posts[0]!).sort()).toEqual(
      [
        "cover",
        "excerpt",
        "pinned",
        "publishedAt",
        "readingMinutes",
        "showOnHomepage",
        "slug",
        "tags",
        "title",
        "updatedAt",
        "wordCount",
      ].sort(),
    );
    expect(posts[0]).toMatchObject({
      title: "Pinned",
      tags: ["React"],
      readingMinutes: 1,
      pinned: true,
    });
    expect(JSON.stringify(posts)).not.toContain("Secret draft title");
    const detail = await service.getPublicPostBySlug("newer");
    expect(detail?.title).toBe("Newer");
    expect(Object.keys(detail!)).toEqual(
      expect.arrayContaining(["body", "coverAlt", "metaTitle", "metaDescription", "ogImage"]),
    );
    expect(await service.getPublicPostBySlug("draft")).toBeNull();
  });

  it("[BLG-002] public reads return an empty list or missing when the tables are missing", async () => {
    const missing = {
      select: () => {
        throw Object.assign(new Error('relation "blog_post" does not exist'), { code: "42P01" });
      },
    } as unknown as typeof db;
    expect(await readPublicPosts(missing, now())).toEqual({ posts: [], life: "max" });
    expect((await readPostSlug(missing, "x", now())).resolution).toEqual({ status: "missing" });
  });

  it("[BLG-002] the default seed creates no posts; the sample seed adds the six drawn posts, the pin, the draft and the intros once", async () => {
    await seed(db);
    expect(await db.select().from(blogPost)).toEqual([]);
    await seedSample(db);
    const rows = await db.select().from(blogPost);
    expect(rows).toHaveLength(7);
    const posts = await service.getPublicPosts();
    expect(posts.map((p) => p.title)).toEqual(SAMPLE_BLOG_POSTS.map((p) => p.title));
    expect(posts.map((p) => p.readingMinutes)).toEqual([6, 8, 5, 7, 4, 6]);
    expect(posts.filter((p) => p.pinned).map((p) => p.slug)).toEqual([SAMPLE_BLOG_POSTS[0]!.slug]);
    const draft = rows.find((r) => r.status === "draft")!;
    expect([draft.draft?.title, draft.draft?.excerpt, draft.draftUpdatedAt !== null]).toEqual([
      "Zustand vs Redux for a booking flow",
      "",
      true,
    ]);
    const [layout] = await db.select().from(homepageLayout);
    expect(layout!.sections.find((s) => s.type === "blog")).toMatchObject(SAMPLE_BLOG_SECTION);
    // Idempotent, and an owner-set intro is never overwritten.
    await db.update(homepageLayout).set({
      sections: layout!.sections.map((s) =>
        s.type === "blog" ? { type: "blog", visible: true, intro: "Mine" } : s,
      ),
    });
    await seedSample(db);
    expect(await db.select().from(blogPost)).toHaveLength(7);
    const [after] = await db.select().from(homepageLayout);
    expect(after!.sections.find((s) => s.type === "blog")).toEqual({
      type: "blog",
      visible: true,
      intro: "Mine",
    });
  });

  it("[BLG-002] the sample seed skips the blog on a database without the blog_post table and seeds the rest", async () => {
    const missingBlog = new Proxy(db, {
      get(target, prop, receiver) {
        if (prop === "select") {
          return (...args: Parameters<typeof db.select>) => {
            const builder = target.select(...args);
            const from = builder.from.bind(builder);
            return Object.assign(builder, {
              from: (table: unknown) => {
                if (table === blogPost) {
                  throw new Error("Failed query", {
                    cause: Object.assign(new Error('relation "blog_post" does not exist'), {
                      code: "42P01",
                    }),
                  });
                }
                return from(table as Parameters<typeof from>[0]);
              },
            });
          };
        }
        const value = Reflect.get(target, prop, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await seedSample(missingBlog);
    warn.mockRestore();
    expect(await db.select().from(blogPost)).toEqual([]);
    expect((await db.select().from(experience)).length).toBeGreaterThan(0);
  });

  it("[BLG-003] create inserts an empty draft with a unique placeholder slug and version 1, revalidating nothing", async () => {
    const first = await create();
    const second = await create();
    expect([first.editing.slug, second.editing.slug]).toEqual(["untitled", "untitled-2"]);
    expect(first).toMatchObject({ status: "draft", version: 1, hasDraft: false });
    expect(first.editing.title).toBe("");
    expect(revalidatedTags).toEqual([]);
  });

  it("[BLG-004] a draft save writes only the draft, bumps the version, keeps updatedAt and revalidates nothing", async () => {
    const post = await published({ title: "Live", slug: "live" });
    const before = (await row(post.id))!;
    const saved = ok(
      await service.saveDraft(post.id, input(post, { title: "Edited" }), post.version),
    ).post;
    const after = (await row(post.id))!;
    expect(saved.version).toBe(post.version + 1);
    expect(after.title).toBe("Live");
    expect(after.draft?.title).toBe("Edited");
    expect(after.draftUpdatedAt).not.toBeNull();
    expect(after.updatedAt.getTime()).toBe(before.updatedAt.getTime());
    expect(revalidatedTags.filter((t) => t === "blog")).toHaveLength(1); // the publish only
  });

  it("[BLG-004] a stale draft save is a version conflict and writes nothing", async () => {
    const post = await draftPost({ title: "One" });
    const stale = await service.saveDraft(post.id, input(post, { title: "Two" }), post.version - 1);
    expect(stale).toEqual({ ok: false, code: "version_conflict" });
    expect((await row(post.id))!.draft?.title).toBe("One");
    expect((await row(post.id))!.version).toBe(post.version);
    expect(await service.saveDraft("00000000-0000-4000-8000-000000000000", input(post), 1)).toEqual(
      {
        ok: false,
        code: "not_found",
      },
    );
  });

  it("[BLG-004] a never-published post's slug follows its draft slug; a published slug stays until the next publish", async () => {
    const post = await draftPost({ slug: "first-slug" });
    expect((await row(post.id))!.slug).toBe("first-slug");
    const renamed = ok(
      await service.saveDraft(post.id, input(post, { slug: "second-slug" }), post.version),
    ).post;
    expect((await row(post.id))!.slug).toBe("second-slug");
    const live = ok(await service.publishPost(post.id, renamed.version, now())).post;
    ok(await service.saveDraft(post.id, input(live, { slug: "third-slug" }), live.version));
    expect((await row(post.id))!.slug).toBe("second-slug");
  });

  it("[BLG-004] a never-published draft whose slug another post uses is still saved, with the server's -2 suffix", async () => {
    await published({ slug: "taken" });
    const post = await draftPost({ slug: "mine" });
    const saved = ok(
      await service.saveDraft(
        post.id,
        input(post, { title: "Changed", slug: "taken" }),
        post.version,
      ),
    ).post;
    expect(saved.version).toBe(post.version + 1);
    expect([saved.editing.title, saved.editing.slug]).toEqual(["Changed", "taken-2"]);
    expect((await row(post.id))!.slug).toBe("taken-2");
  });

  it("[BLG-004] a published post's draft with a taken slug is saved as typed, the live slug stays and publish answers slug_taken", async () => {
    await published({ slug: "taken" });
    const live = await published({ slug: "live-one" });
    const saved = ok(
      await service.saveDraft(
        live.id,
        input(live, { title: "Edited", slug: "taken" }),
        live.version,
      ),
    ).post;
    expect([saved.editing.title, saved.editing.slug]).toEqual(["Edited", "taken"]);
    expect((await row(live.id))!.slug).toBe("live-one");
    const refused = await service.publishPost(live.id, saved.version, now());
    expect(refused).toMatchObject({ ok: false, code: "slug_taken", issues: [{ path: ["slug"] }] });
    expect((await row(live.id))!.title).toBe("Hello world");
  });

  it("[BLG-009] invalid input is validation_failed with field paths (a 121-character Bengali title)", async () => {
    const post = await create();
    const result = await service.saveDraft(
      post.id,
      input(post, { title: "ক".repeat(121), tags: ["React", "react"] }),
      post.version,
    );
    expect(result.ok).toBe(false);
    if (result.ok || result.code !== "validation_failed")
      throw new Error("expected validation_failed");
    expect(result.issues.map((i) => i.path.join("."))).toEqual(["title", "tags.1"]);
    const fine = await service.saveDraft(
      post.id,
      input(post, { title: "ক".repeat(120) }),
      post.version,
    );
    expect(fine.ok).toBe(true);
  });

  it("[BLG-011] the word count is stored on every draft save and on publish", async () => {
    const post = await draftPost({ body: doc(words(250)) });
    expect((await row(post.id))!.draft?.wordCount).toBe(250);
    expect(post.wordCount).toBe(250);
    const live = ok(await service.publishPost(post.id, post.version, now())).post;
    const stored = (await row(live.id))!;
    expect([stored.wordCount, stored.bodyText.split(" ").length]).toEqual([250, 250]);
    expect((await service.getPublicPosts())[0]!.readingMinutes).toBe(2);
  });

  it("[BLG-005] publish refuses the blocking checks with the failing fields and changes nothing", async () => {
    const post = await create();
    const empty = ok(
      await service.saveDraft(
        post.id,
        input(post, { title: "", excerpt: "", body: emptyPostSnapshot().body }),
        post.version,
      ),
    ).post;
    const result = await service.publishPost(post.id, empty.version, now());
    expect(result.ok).toBe(false);
    if (result.ok || result.code !== "validation_failed")
      throw new Error("expected validation_failed");
    expect(result.issues.map((i) => i.path[0])).toEqual(["title", "excerpt", "body"]);
    expect((await row(post.id))!.status).toBe("draft");
    expect(revalidatedTags).toEqual([]);
  });

  it("[BLG-005] publish copies the draft, clears it, revalidates blog before answering and the next read sees it", async () => {
    const post = await draftPost({ title: "Fresh", slug: "fresh" });
    expect(await service.getPublicPosts()).toEqual([]);
    const live = ok(await service.publishPost(post.id, post.version, now())).post;
    expect(revalidatedTags).toEqual(["blog"]);
    expect(revalidatedPaths).toEqual(["/blog/[slug]"]);
    expect(live).toMatchObject({ status: "published", hasDraft: false, version: post.version + 1 });
    const stored = (await row(post.id))!;
    expect([stored.title, stored.draft, stored.scheduledAt]).toEqual(["Fresh", null, null]);
    expect((await service.getPublicPosts()).map((p) => p.slug)).toEqual(["fresh"]);
    // A stale publish is a conflict and changes nothing public.
    revalidatedTags.length = 0;
    expect(await service.publishPost(post.id, post.version, now())).toEqual({
      ok: false,
      code: "version_conflict",
    });
    expect(revalidatedTags).toEqual([]);
  });

  it("[BLG-005] a past Publish date backdates; republishing keeps the original date unless the field changed", async () => {
    const past = "2025-03-04T10:00:00.000Z";
    const post = await published({ publishDate: past });
    expect((await row(post.id))!.publishedAt?.toISOString()).toBe(past);
    const edited = ok(
      await service.saveDraft(post.id, input(post, { title: "Edited" }), post.version),
    ).post;
    const republished = ok(await service.publishPost(post.id, edited.version, now())).post;
    expect(republished.publishedAt?.toISOString()).toBe(past);
    const moved = ok(
      await service.saveDraft(
        post.id,
        input(republished, { publishDate: "2025-05-06T10:00:00.000Z" }),
        republished.version,
      ),
    ).post;
    const again = ok(await service.publishPost(post.id, moved.version, now())).post;
    expect(again.publishedAt?.toISOString()).toBe("2025-05-06T10:00:00.000Z");
    // No date: now.
    const fresh = await published({ slug: "fresh" });
    expect(Math.abs(fresh.publishedAt!.getTime() - Date.now())).toBeLessThan(MINUTE);
  });

  it("[BLG-005] publishing a pinned post unpins the previous one in the same transaction and bumps its version", async () => {
    const first = await published({ slug: "first", pinned: true });
    const second = await draftPost({ slug: "second", pinned: true });
    expect(second.pinnedOther).toEqual({ id: first.id, title: "Hello world" });
    ok(await service.publishPost(second.id, second.version, now()));
    const [a, b] = [(await row(first.id))!, (await row(second.id))!];
    expect([a.pinned, b.pinned]).toEqual([false, true]);
    expect(a.version).toBe(first.version + 1);
  });

  it("[BLG-012] the pin is exclusive and leads the public order and the home selection", async () => {
    await published({ slug: "old-pin", pinned: true });
    await published({ slug: "newest" });
    await published({ slug: "new-pin", pinned: true });
    await published({ slug: "hidden", showOnHomepage: false });
    const posts = await service.getPublicPosts();
    expect(posts.filter((p) => p.pinned).map((p) => p.slug)).toEqual(["new-pin"]);
    expect(posts[0]!.slug).toBe("new-pin");
    expect(homeSelection(posts).map((p) => p.slug)).toEqual(["new-pin", "newest", "old-pin"]);
    expect(posts.map((p) => p.slug)).toContain("hidden");
  });

  it("[BLG-006] schedule refuses a time under 1 minute or over 1 year ahead at `at`", async () => {
    const post = await draftPost();
    for (const at of [
      later(30_000),
      new Date(Date.now() - MINUTE),
      later(367 * 24 * 60 * MINUTE),
    ]) {
      const result = await service.schedulePost(post.id, at, post.version, now());
      expect(result).toMatchObject({
        ok: false,
        code: "validation_failed",
        issues: [{ path: ["at"] }],
      });
    }
    expect((await row(post.id))!.status).toBe("draft");
  });

  it("[BLG-006] a scheduled post is copied, hidden until its time, promoted by a later clock and idempotently", async () => {
    const post = await draftPost({ slug: "soon", title: "Soon" });
    const at = later(10 * MINUTE);
    const scheduled = ok(await service.schedulePost(post.id, at, post.version, now())).post;
    expect(revalidatedTags).toEqual(["blog"]);
    const stored = (await row(post.id))!;
    expect([stored.status, stored.title, stored.draft]).toEqual(["scheduled", "Soon", null]);
    expect([stored.scheduledAt?.getTime(), stored.publishedAt?.getTime()]).toEqual([
      at.getTime(),
      at.getTime(),
    ]);
    expect(await service.getPublicPosts()).toEqual([]);
    expect(await service.promoteDuePosts(now())).toEqual({ promoted: [] });
    const due = new Date(at.getTime() + 1000);
    expect(await service.promoteDuePosts(due)).toEqual({ promoted: [post.id] });
    expect(await service.promoteDuePosts(due)).toEqual({ promoted: [] });
    const promoted = (await row(post.id))!;
    expect([promoted.status, promoted.scheduledAt, promoted.version]).toEqual([
      "published",
      null,
      scheduled.version,
    ]);
    expect(promoted.updatedAt.getTime()).toBe(stored.updatedAt.getTime());
    expect(promoted.publishedAt?.getTime()).toBe(at.getTime());
  });

  it("[BLG-006] unschedule returns the post to a draft keeping its content in the draft", async () => {
    const post = await draftPost({ title: "Kept", slug: "kept" });
    const scheduled = ok(
      await service.schedulePost(post.id, later(60 * MINUTE), post.version, now()),
    ).post;
    revalidatedTags.length = 0;
    const back = ok(await service.unschedulePost(post.id, scheduled.version, now())).post;
    expect(revalidatedTags).toEqual(["blog"]);
    expect(back).toMatchObject({
      status: "draft",
      hasDraft: true,
      scheduledAt: null,
      publishedAt: null,
    });
    expect([back.editing.title, back.editing.publishDate]).toEqual(["Kept", null]);
    expect(await service.unschedulePost(post.id, back.version, now())).toMatchObject({
      ok: false,
      code: "validation_failed",
    });
  });

  it("[BLG-006] scheduling a pinned post unpins the current pin at once and revalidates; unscheduling restores no pin", async () => {
    const current = await published({ slug: "current-pin", pinned: true });
    const next = await draftPost({ slug: "next-pin", pinned: true });
    revalidatedTags.length = 0;
    const scheduled = ok(
      await service.schedulePost(next.id, later(60 * MINUTE), next.version, now()),
    ).post;
    expect(revalidatedTags).toEqual(["blog"]);
    const pinnedRows = async () =>
      (await db.select().from(blogPost)).filter((r) => r.pinned).map((r) => r.slug);
    expect(await pinnedRows()).toEqual(["next-pin"]);
    expect((await row(current.id))!.version).toBe(current.version + 1);
    // The site shows no pinned post until the scheduled one is due.
    expect((await service.getPublicPosts()).filter((p) => p.pinned)).toEqual([]);
    ok(await service.unschedulePost(next.id, scheduled.version, now()));
    expect(await pinnedRows()).toEqual([]);
    const back = (await service.readAdminPost(next.id))!;
    // The draft keeps the owner's switch; the previous pin is not restored.
    expect([back.editing.pinned, (await row(current.id))!.pinned]).toEqual([true, false]);
  });

  it("[BLG-006] unscheduling a post that was public before leaves a past publishedAt, never the scheduled time", async () => {
    const live = await published({ slug: "was-live" });
    const firstPublic = (await row(live.id))!.firstPublishedAt!;
    const moved = ok(await service.unpublishPost(live.id, live.version, now())).post;
    const scheduled = ok(
      await service.schedulePost(live.id, later(60 * MINUTE), moved.version, now()),
    ).post;
    const back = ok(await service.unschedulePost(live.id, scheduled.version, now())).post;
    expect(back.publishedAt!.getTime()).toBeLessThanOrEqual(Date.now());
    expect(back.publishedAt!.getTime()).toBe(firstPublic.getTime());
    expect(back.scheduledAt).toBeNull();
  });

  it("[BLG-006] scheduling a published post, or unscheduling one whose time has come, is already_published", async () => {
    const live = await published();
    expect(await service.schedulePost(live.id, later(60 * MINUTE), live.version, now())).toEqual({
      ok: false,
      code: "already_published",
    });
    const post = await draftPost({ slug: "due" });
    const at = later(2 * MINUTE);
    const scheduled = ok(await service.schedulePost(post.id, at, post.version, now())).post;
    expect(
      await service.unschedulePost(post.id, scheduled.version, new Date(at.getTime() + 1000)),
    ).toEqual({ ok: false, code: "already_published" });
    expect((await row(post.id))!.status).toBe("published");
  });

  it("[BLG-007] discard returns a published post to its live values; a never-published draft has nothing to discard", async () => {
    const live = await published({ title: "Live" });
    const edited = ok(
      await service.saveDraft(live.id, input(live, { title: "Draft" }), live.version),
    ).post;
    const discarded = ok(await service.discardDraft(live.id, edited.version)).post;
    expect([discarded.hasDraft, discarded.editing.title]).toEqual([false, "Live"]);
    expect(revalidatedTags).toEqual(["blog"]); // the publish only
    const draft = await draftPost({ slug: "never" });
    expect(await service.discardDraft(draft.id, draft.version)).toMatchObject({
      ok: false,
      code: "validation_failed",
    });
    expect(await service.discardDraft(live.id, edited.version)).toEqual({
      ok: false,
      code: "version_conflict",
    });
  });

  it("[BLG-007] move to drafts takes the post off the site, keeps the content and clears the pin", async () => {
    const live = await published({ title: "Pinned", slug: "pinned", pinned: true });
    revalidatedTags.length = 0;
    const moved = ok(await service.unpublishPost(live.id, live.version, now())).post;
    expect(revalidatedTags).toEqual(["blog"]);
    expect(moved).toMatchObject({ status: "draft", hasDraft: true });
    expect([moved.editing.title, moved.editing.pinned, (await row(live.id))!.pinned]).toEqual([
      "Pinned",
      false,
      false,
    ]);
    expect(await service.getPublicPosts()).toEqual([]);
    expect(await service.unpublishPost(live.id, moved.version, now())).toMatchObject({
      ok: false,
      code: "validation_failed",
    });
  });

  it("[BLG-007] duplicate makes an unpinned never-published copy with (copy) and a new slug, revalidating nothing", async () => {
    const live = await published({
      title: "Original",
      slug: "original",
      pinned: true,
      tags: ["React"],
    });
    revalidatedTags.length = 0;
    const copy = ok(await service.duplicatePost(live.id, live.version)).post;
    expect(revalidatedTags).toEqual([]);
    expect(copy).toMatchObject({ status: "draft", version: 1, firstPublishedAt: null });
    expect([copy.editing.title, copy.editing.slug, copy.editing.pinned, copy.editing.tags]).toEqual(
      ["Original (copy)", "original-2", false, ["React"]],
    );
    expect(await service.duplicatePost(live.id, live.version + 5)).toEqual({
      ok: false,
      code: "version_conflict",
    });
  });

  it("[BLG-007] delete removes the post and its redirects, is version checked and revalidates a public post", async () => {
    const live = await published({ slug: "first-name" });
    const renamed = ok(
      await service.saveDraft(live.id, input(live, { slug: "second-name" }), live.version),
    ).post;
    const republished = ok(await service.publishPost(live.id, renamed.version, now())).post;
    expect(await db.select().from(blogPostSlugRedirect)).toHaveLength(1);
    expect(await service.deletePost(live.id, republished.version - 1, now())).toEqual({
      ok: false,
      code: "version_conflict",
    });
    revalidatedTags.length = 0;
    expect(await service.deletePost(live.id, republished.version, now())).toEqual({ ok: true });
    expect(revalidatedTags).toEqual(["blog"]);
    expect(await db.select().from(blogPost)).toEqual([]);
    expect(await db.select().from(blogPostSlugRedirect)).toEqual([]);
    // A never-public draft changes nothing public.
    const draft = await draftPost({ slug: "draft-only" });
    revalidatedTags.length = 0;
    expect(await service.deletePost(draft.id, draft.version, now())).toEqual({ ok: true });
    expect(revalidatedTags).toEqual([]);
    expect(await service.deletePost(draft.id, draft.version, now())).toEqual({
      ok: false,
      code: "not_found",
    });
  });

  it("[BLG-008] the cached read hides a post scheduled ahead, sets cacheLife to its due time and shows it once the clock passes, without a write", async () => {
    const post = await draftPost({ slug: "timed" });
    const at = later(5 * MINUTE);
    ok(await service.schedulePost(post.id, at, post.version, now()));
    const versionBefore = (await row(post.id))!.version;
    expect(await service.getPublicPosts()).toEqual([]);
    const life = cacheLifeCalls.at(-1) as { revalidate: number };
    expect(life.revalidate).toBeGreaterThanOrEqual(290);
    expect(life.revalidate).toBeLessThanOrEqual(300);
    expect((await service.resolvePostSlug("timed")).status).toBe("missing");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(at.getTime() + 1000));
    expect((await service.getPublicPosts()).map((p) => p.slug)).toEqual(["timed"]);
    expect(cacheLifeCalls.at(-1)).toBe("max");
    expect((await service.resolvePostSlug("timed")).status).toBe("live");
    vi.useRealTimers();
    const stored = (await row(post.id))!;
    expect([stored.status, stored.version]).toEqual(["scheduled", versionBefore]);
  });

  it("[BLG-008] a draft, a post scheduled ahead and a deleted post never reach the cached reads; a due one does", async () => {
    await draftPost({ slug: "a-draft" });
    const ahead = await draftPost({ slug: "ahead" });
    ok(await service.schedulePost(ahead.id, later(60 * MINUTE), ahead.version, now()));
    const gone = await published({ slug: "gone" });
    ok(await service.deletePost(gone.id, gone.version, now()));
    const due = await draftPost({ slug: "due-now" });
    ok(await service.schedulePost(due.id, later(2 * MINUTE), due.version, now()));
    await db
      .update(blogPost)
      .set({ scheduledAt: new Date(Date.now() - 1000), publishedAt: new Date(Date.now() - 1000) })
      .where(eq(blogPost.id, due.id));
    expect((await service.getPublicPosts()).map((p) => p.slug)).toEqual(["due-now"]);
    for (const slug of ["a-draft", "ahead", "gone"]) {
      expect((await service.resolvePostSlug(slug)).status, slug).toBe("missing");
    }
    expect((await service.resolvePostSlug("due-now")).status).toBe("live");
  });

  it("[BLG-010] a published slug change stores a redirect; the old slug resolves to the current one", async () => {
    const live = await published({ slug: "old-name" });
    const renamed = ok(
      await service.saveDraft(live.id, input(live, { slug: "new-name" }), live.version),
    ).post;
    // Until the next publish the live slug stays.
    expect((await service.resolvePostSlug("old-name")).status).toBe("live");
    ok(await service.publishPost(live.id, renamed.version, now()));
    expect(await service.resolvePostSlug("old-name")).toEqual({
      status: "redirect",
      slug: "new-name",
    });
    expect((await service.resolvePostSlug("new-name")).status).toBe("live");
    // Moved to drafts: the old slug no longer redirects anywhere.
    const current = (await service.readAdminPost(live.id))!;
    ok(await service.unpublishPost(live.id, current.version, now()));
    expect((await service.resolvePostSlug("old-name")).status).toBe("missing");
  });

  it("[BLG-010] a live slug wins: another post publishing an old slug deletes that redirect", async () => {
    const a = await published({ slug: "shared" });
    const renamed = ok(await service.saveDraft(a.id, input(a, { slug: "a-new" }), a.version)).post;
    ok(await service.publishPost(a.id, renamed.version, now()));
    // The old slug is taken (it redirects) for another post's never-published draft: it gets a suffix…
    const b = await draftPost({ slug: "b" });
    const bSaved = ok(await service.saveDraft(b.id, input(b, { slug: "shared" }), b.version)).post;
    expect(bSaved.editing.slug).toBe("shared-2");
    // …but its own post may take it back: the redirect goes, the live slug wins.
    const current = (await service.readAdminPost(a.id))!;
    const back = ok(
      await service.saveDraft(a.id, input(current, { slug: "shared" }), current.version),
    ).post;
    ok(await service.publishPost(a.id, back.version, now()));
    expect((await service.resolvePostSlug("shared")).status).toBe("live");
    expect((await db.select().from(blogPostSlugRedirect)).map((r) => r.oldSlug)).toEqual(["a-new"]);
  });

  it("[BLG-010] generated slugs avoid live, draft and old slugs", async () => {
    const live = await published({ title: "Same title", slug: "same-title" });
    const renamed = ok(
      await service.saveDraft(
        live.id,
        input(live, { title: "Same title", slug: "renamed" }),
        live.version,
      ),
    ).post;
    ok(await service.publishPost(live.id, renamed.version, now()));
    // "same-title" is now an old slug; "renamed" is live; a draft holds "same-title-2".
    await draftPost({ slug: "same-title-2" });
    const current = (await service.readAdminPost(live.id))!;
    const copy = ok(await service.duplicatePost(live.id, current.version)).post;
    expect(copy.editing.slug).toBe("same-title-3");
  });

  it("[BLG-015] a draft save that drops an inline image keeps it and its sibling widths (an undo can bring it back)", async () => {
    const storage = createFakeStorage();
    const src = key("-w1600");
    const base = src.replace("-w1600.webp", "");
    const siblings = [`${base}-w480.webp`, `${base}-w960.webp`, src];
    for (const k of siblings) await storage.put(k, new Uint8Array([1]), "image/webp");
    const post = await draftPost({ body: doc(words(5), [src]) });
    const saved = await service.saveDraft(
      post.id,
      input(post, { body: doc(words(5)) }),
      post.version,
      now(),
      { storage },
    );
    expect(saved.ok).toBe(true);
    for (const k of siblings) expect(await storage.get(k), k).not.toBeNull();
    // The undo puts it back: the next draft save holds it again, nothing was lost.
    const back = ok(
      await service.saveDraft(
        post.id,
        input(post, { body: doc(words(5), [src]) }),
        saved.ok ? saved.post.version : 0,
        now(),
        { storage },
      ),
    ).post;
    expect(JSON.stringify(back.editing.body)).toContain(src);
  });

  it("[BLG-015] publish removes an inline image the live post held and the new version drops, with its sibling widths", async () => {
    const storage = createFakeStorage();
    const src = key("-w1600");
    const base = src.replace("-w1600.webp", "");
    const siblings = [`${base}-w480.webp`, `${base}-w960.webp`, src];
    const kept = key("-w1600");
    for (const k of [...siblings, kept]) await storage.put(k, new Uint8Array([1]), "image/webp");
    const live = await published({ body: doc(words(5), [src, kept]) });
    const edited = ok(
      await service.saveDraft(
        live.id,
        input(live, { body: doc(words(5), [kept]) }),
        live.version,
        now(),
        { storage },
      ),
    ).post;
    // The draft save deleted nothing.
    for (const k of siblings) expect(await storage.get(k), k).not.toBeNull();
    ok(await service.publishPost(live.id, edited.version, now(), { storage }));
    for (const k of siblings) expect(await storage.get(k), k).toBeNull();
    expect(await storage.get(kept)).not.toBeNull();
  });

  it("[BLG-015] a publish and a delete remove media only after the blog revalidation", async () => {
    const storage = createFakeStorage();
    const revalidatedAtDelete: boolean[] = [];
    const remove = storage.delete.bind(storage);
    storage.delete = async (k: string) => {
      revalidatedAtDelete.push(revalidatedTags.includes("blog"));
      return remove(k);
    };
    const first = key("-og");
    const second = key("-og");
    for (const k of [first, second]) await storage.put(k, new Uint8Array([1]), "image/webp");
    const live = await published({ ogImageKey: first }, { storage });
    const edited = ok(
      await service.saveDraft(live.id, input(live, { ogImageKey: second }), live.version),
    ).post;
    revalidatedTags.length = 0;
    const republished = ok(
      await service.publishPost(live.id, edited.version, now(), { storage }),
    ).post;
    expect(await storage.get(first)).toBeNull();
    revalidatedTags.length = 0;
    ok(await service.deletePost(live.id, republished.version, now(), { storage }));
    expect(await storage.get(second)).toBeNull();
    expect(revalidatedAtDelete).toEqual([true, true]);
  });

  it("[BLG-015] a schedule removes media the post no longer holds, after the blog revalidation", async () => {
    const storage = createFakeStorage();
    const revalidatedAtDelete: boolean[] = [];
    const remove = storage.delete.bind(storage);
    storage.delete = async (k: string) => {
      revalidatedAtDelete.push(revalidatedTags.includes("blog"));
      return remove(k);
    };
    const oldCover = key();
    const newCover = key();
    for (const k of [oldCover, newCover]) await storage.put(k, new Uint8Array([1]), "image/webp");
    // A once-public post (moved to drafts) whose columns still hold the old cover gets a new one in its draft.
    const live = await published({ slug: "cover-swap", coverKey: oldCover });
    const moved = ok(await service.unpublishPost(live.id, live.version, now())).post;
    const edited = ok(
      await service.saveDraft(live.id, input(moved, { coverKey: newCover }), moved.version),
    ).post;
    revalidatedTags.length = 0;
    ok(await service.schedulePost(live.id, later(60 * MINUTE), edited.version, now(), { storage }));
    expect(await storage.get(oldCover)).toBeNull();
    expect(await storage.get(newCover)).not.toBeNull();
    expect(revalidatedAtDelete).toEqual([true]);
  });

  it("[BLG-015] discard deletes draft-only media and keeps the live cover; delete keeps keys another post holds", async () => {
    const storage = createFakeStorage();
    const liveCover = key();
    const draftCover = key();
    const shared = key("-og");
    for (const k of [liveCover, draftCover, shared])
      await storage.put(k, new Uint8Array([1]), "image/webp");
    const live = await published({ coverKey: liveCover, ogImageKey: shared });
    await published({ slug: "other", ogImageKey: shared });
    const edited = ok(
      await service.saveDraft(live.id, input(live, { coverKey: draftCover }), live.version),
    ).post;
    const discarded = ok(await service.discardDraft(live.id, edited.version, { storage })).post;
    expect(await storage.get(draftCover)).toBeNull();
    expect(await storage.get(liveCover)).not.toBeNull();
    ok(await service.deletePost(live.id, discarded.version, now(), { storage }));
    expect(await storage.get(liveCover)).toBeNull();
    expect(await storage.get(shared)).not.toBeNull();
  });

  it("[BLG-015] other features' cleanups never delete a key a post holds, in its draft or its published columns", async () => {
    const storage = createFakeStorage();
    const inDraft = key();
    const inLive = key();
    for (const k of [inDraft, inLive]) await storage.put(k, new Uint8Array([1]), "image/webp");
    const live = await published({ coverKey: inLive });
    ok(await service.saveDraft(live.id, input(live, { coverKey: inDraft }), live.version));
    expect(await isUploadKeyReferencedAnywhere(db, inDraft)).toBe(true);
    expect(await isUploadKeyReferencedAnywhere(db, inLive)).toBe(true);
    await projectsFeature.cleanupProjectMedia([inDraft, inLive], new Set(), { db, storage });
    expect(await storage.get(inDraft)).not.toBeNull();
    expect(await storage.get(inLive)).not.toBeNull();
  });

  it("[BLG-015] a failing cleanup never fails the write", async () => {
    const storage = createFakeStorage();
    const cover = key();
    await storage.put(cover, new Uint8Array([1]), "image/webp");
    storage.delete = async () => {
      throw new Error("r2 down");
    };
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const live = await published({ coverKey: cover });
    const edited = ok(
      await service.saveDraft(live.id, input(live, { coverKey: null }), live.version, now(), {
        storage,
      }),
    ).post;
    const republished = await service.publishPost(live.id, edited.version, now(), { storage });
    const deleted = await service.deletePost(
      live.id,
      republished.ok ? republished.post.version : 0,
      now(),
      {
        getStorage: async () => {
          throw new Error("not configured");
        },
      },
    );
    log.mockRestore();
    expect([republished.ok, deleted]).toEqual([true, { ok: true }]);
    expect(await storage.get(cover)).not.toBeNull();
  });

  it("[BLG-006] the admin list promotes due posts so tabs and counts agree with the site", async () => {
    const post = await draftPost({ slug: "promote-me" });
    const at = later(2 * MINUTE);
    ok(await service.schedulePost(post.id, at, post.version, now()));
    await draftPost({ slug: "a-draft" });
    const before = await service.readAdminPosts({}, now());
    expect(before.counts).toEqual({ all: 2, published: 0, scheduled: 1, drafts: 1 });
    const after = await service.readAdminPosts({ tab: "published" }, new Date(at.getTime() + 1000));
    expect(after.counts).toEqual({ all: 2, published: 1, scheduled: 0, drafts: 1 });
    expect(after.items.map((i) => i.slug)).toEqual(["promote-me"]);
  });

  it("[BLG-035] after its time the list shows a scheduled post as Published with its date (injected clock)", async () => {
    const post = await draftPost({ slug: "due-soon" });
    const at = later(MINUTE + 5_000);
    ok(await service.schedulePost(post.id, at, post.version, now()));
    const early = await service.readAdminPosts({}, now());
    expect(early.items.find((i) => i.slug === "due-soon")?.status).toBe("scheduled");
    const due = await service.readAdminPosts({}, new Date(at.getTime() + 1000));
    const item = due.items.find((i) => i.slug === "due-soon");
    expect(item?.status).toBe("published");
    expect(item?.publishedAt?.toISOString()).toBe(at.toISOString());
  });

  it("[BLG-039] tags in use are suggested most used first, one per NFC lower-case key", async () => {
    await draftPost({ slug: "a", tags: ["React", "Next.js"] });
    await draftPost({ slug: "b", tags: ["react"] });
    await draftPost({ slug: "c", tags: ["Café"] });
    expect(await service.listTags()).toEqual(["React", "Café", "Next.js"]);
  });
});
