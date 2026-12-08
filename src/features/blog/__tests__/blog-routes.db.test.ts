import { randomBytes } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { Pool } from "pg";
import sharp from "sharp";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAuth } from "@/features/auth";
import { cookiesFrom, createTestOwner, signInTestOwner } from "@/features/auth/testing";
import { createFakeStorage } from "@/features/storage/testing";
import { resetTestDb } from "@/server/db/test-helpers";
import { testDbNotReadyReason } from "@/server/db/test-ready";
import { StorageNotConfiguredError } from "@/server/errors";
import type { RichTextDoc } from "@/shared/lib/rich-text/types";
import type { AdminPost, AdminPostList, PostDraftInput } from "../schemas/post";

const revalidatedTags: string[] = [];
vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: (tag: string) => {
    revalidatedTags.push(tag);
  },
  revalidatePath: () => {},
}));

const testUrl = process.env.TEST_DATABASE_URL;
// Anything that falls back to `getDb()` (the cached public reads) reaches the test database, never `.env.local`.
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
    await probe.query("select time_zone from site_settings limit 1");
    return undefined;
  } catch {
    return "blog tables or site_settings.time_zone missing (run `pnpm db:migrate:test`)";
  } finally {
    await probe.end().catch(() => {});
  }
}

const notReady = await notReadyReason();
if (notReady) {
  const message = `Integration tests need a prepared test branch: ${notReady}`;
  if (process.env.CI) {
    it("[BLG-020] the test database is prepared in CI", () => {
      throw new Error(message);
    });
  } else {
    console.warn(`[skipped] ${message}`);
  }
}

const { getDb } = await import("@/server/db/client");
// The app imports every feature, so every upload key reference source and the blog hooks are registered.
const { createApp } = await import("@/server/app");
const { seed } = await import("@/server/db/seed");
const { blogPost, siteSettings, rateLimit: rateLimitTable } = await import("@/server/db/schema");

const BASE = "http://localhost:3000";
const UNKNOWN_ID = "00000000-0000-4000-8000-00000000ffff";
const MEDIA = "https://media.example";
const MINUTE = 60_000;

const words = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(" ");
const doc = (text: string, images: string[] = []): RichTextDoc => ({
  type: "doc",
  content: [
    { type: "paragraph", content: [{ type: "text", text }] },
    ...images.map((src) => ({
      type: "image" as const,
      attrs: { src, alt: "Diagram", width: 1600, height: 900, decorative: false },
    })),
  ],
});

async function png(width: number, height: number): Promise<Uint8Array> {
  const bytes = await sharp({
    create: { width, height, channels: 3, background: { r: 20, g: 120, b: 200 } },
  })
    .png()
    .toBuffer();
  return new Uint8Array(bytes);
}

describe.skipIf(Boolean(notReady))("blog API routes", { timeout: 120_000 }, () => {
  const db = getDb();
  const auth = createAuth({
    db,
    secret: randomBytes(32).toString("hex"),
    baseURL: BASE,
    trustedOrigins: [BASE],
    production: false,
  });
  const storage = createFakeStorage();
  const processed: string[] = [];

  // The public routes keep their default reads (the cached `getPublicPosts` / `resolvePostSlug`, on the test
  // database here), so the visibility rule they apply is the real one.
  const app = createApp({
    auth: () => auth,
    settings: { db: () => db },
    blog: {
      db: () => db,
      getStorage: async () => storage,
      rateLimit: async (ownerId) => {
        processed.push(ownerId);
        return { ok: true };
      },
    },
  });

  let headers: Record<string, string>;
  let ownerId: string;
  let owner: Awaited<ReturnType<typeof createTestOwner>>;
  const call = (method: string, path: string, body?: unknown, extra = headers) =>
    app.request(`${BASE}/api${path}`, {
      method,
      headers: extra,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  const errorOf = async (res: Response) =>
    (
      (await res.json()) as {
        error: { code: string; issues?: { path: string[]; message: string }[] };
      }
    ).error;
  const json = async <T>(res: Response) => (await res.json()) as T;

  async function create(): Promise<AdminPost> {
    const res = await call("POST", "/admin/blog", {});
    expect(res.status).toBe(201);
    return (await json<{ post: AdminPost }>(res)).post;
  }

  function input(post: AdminPost, overrides: Partial<PostDraftInput> = {}): PostDraftInput {
    return {
      ...post.editing,
      title: "Hello world",
      excerpt: "A short excerpt.",
      body: doc(words(12)),
      slug: "hello-world",
      ...overrides,
    };
  }

  async function save(post: AdminPost, overrides: Partial<PostDraftInput> = {}, extra = {}) {
    const res = await call("PUT", `/admin/blog/${post.id}/draft`, {
      version: post.version,
      post: input(post, overrides),
      ...extra,
    });
    expect(res.status, JSON.stringify(await res.clone().json())).toBe(200);
    return (await json<{ post: AdminPost }>(res)).post;
  }

  async function action(post: AdminPost, name: string, extra: Record<string, unknown> = {}) {
    const res = await call("POST", `/admin/blog/${post.id}/${name}`, {
      version: post.version,
      ...extra,
    });
    expect(res.status, `${name}: ${JSON.stringify(await res.clone().json())}`).toBeLessThan(300);
    return (await json<{ post: AdminPost }>(res)).post;
  }

  async function published(overrides: Partial<PostDraftInput> = {}): Promise<AdminPost> {
    return action(await save(await create(), overrides), "publish");
  }

  const rowOf = async (id: string) =>
    (await db.select().from(blogPost).where(eq(blogPost.id, id)))[0];

  beforeEach(async () => {
    await resetTestDb();
    await seed(db);
    await db
      .update(siteSettings)
      .set({ storagePublicBaseUrl: MEDIA })
      .where(eq(siteSettings.id, 1));
    revalidatedTags.length = 0;
    processed.length = 0;
    storage.objects.clear();
    owner = await createTestOwner(auth);
    ownerId = owner.id;
    headers = {
      Cookie: await signInTestOwner(auth, owner),
      Origin: BASE,
      "Content-Type": "application/json",
    };
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  afterAll(async () => {
    await (db.$client as Pool).end().catch(() => {});
  });

  it("[BLG-020] the owner creates (201), reads, saves, publishes and lists posts; answers carry the bumped versions", async () => {
    const created = await create();
    expect(created).toMatchObject({ status: "draft", version: 1, editing: { slug: "untitled" } });
    expect(revalidatedTags).toEqual([]);

    const one = await call("GET", `/admin/blog/${created.id}`);
    expect(one.status).toBe(200);
    expect((await json<{ post: AdminPost }>(one)).post.id).toBe(created.id);

    const saved = await save(created, { tags: ["Performance", "Next.js"] });
    expect(saved).toMatchObject({
      version: 2,
      editing: { title: "Hello world", slug: "hello-world" },
    });
    // A draft save never revalidates (BLG-004).
    expect(revalidatedTags).toEqual([]);

    const live = await action(saved, "publish");
    expect(live).toMatchObject({ status: "published", version: 3, hasDraft: false });
    expect(revalidatedTags).toContain("blog");

    const list = await json<AdminPostList>(await call("GET", "/admin/blog"));
    expect(list.items.map((item) => [item.title, item.status])).toEqual([
      ["Hello world", "published"],
    ]);
    expect(list.counts).toEqual({ all: 1, published: 1, scheduled: 0, drafts: 0 });

    const tags = await json<{ tags: string[] }>(await call("GET", "/admin/blog/tags"));
    expect(tags.tags.sort()).toEqual(["Next.js", "Performance"]);
  });

  it("[BLG-020] a session that has not passed the second factor answers 401 on every admin route", async () => {
    const post = await save(await create());
    const half = await auth.api.signInEmail({
      body: { email: owner.email, password: owner.password },
      returnHeaders: true,
    });
    expect(half.response).toMatchObject({ twoFactorRedirect: true });
    const pending = {
      Cookie: cookiesFrom(half.headers),
      Origin: BASE,
      "Content-Type": "application/json",
    };
    const id = post.id;
    const v = { version: post.version };
    for (const [method, path, body] of [
      ["GET", "/admin/blog"],
      ["POST", "/admin/blog", {}],
      ["GET", "/admin/blog/tags"],
      ["POST", "/admin/blog/media/process", { kind: "cover", key: "x" }],
      ["GET", `/admin/blog/${id}`],
      ["PUT", `/admin/blog/${id}/draft`, { ...v, post: input(post, { title: "Changed" }) }],
      ["POST", `/admin/blog/${id}/publish`, v],
      [
        "POST",
        `/admin/blog/${id}/schedule`,
        { ...v, at: new Date(Date.now() + 60 * MINUTE).toISOString() },
      ],
      ["POST", `/admin/blog/${id}/unschedule`, v],
      ["POST", `/admin/blog/${id}/discard`, v],
      ["POST", `/admin/blog/${id}/unpublish`, v],
      ["POST", `/admin/blog/${id}/duplicate`, v],
      ["DELETE", `/admin/blog/${id}`, v],
    ] as const) {
      const res = await call(method, path, body, pending);
      expect(res.status, `${method} ${path}`).toBe(401);
      expect((await errorOf(res)).code).toBe("unauthorized");
    }
    // Nothing was written by the refused calls.
    const rows = await db.select().from(blogPost);
    expect(rows.map((r) => [r.status, r.version, r.draft?.title])).toEqual([
      ["draft", 2, "Hello world"],
    ]);
  });

  it("[BLG-020] every write with a stale version answers 409 version_conflict and writes nothing", async () => {
    const post = await published();
    const before = await rowOf(post.id);
    const stale = { version: post.version - 1 };
    for (const [method, path, body] of [
      [
        "PUT",
        `/admin/blog/${post.id}/draft`,
        { ...stale, post: input(post, { title: "Changed" }) },
      ],
      ["POST", `/admin/blog/${post.id}/publish`, stale],
      [
        "POST",
        `/admin/blog/${post.id}/schedule`,
        { ...stale, at: new Date(Date.now() + 60 * MINUTE).toISOString() },
      ],
      ["POST", `/admin/blog/${post.id}/unschedule`, stale],
      ["POST", `/admin/blog/${post.id}/discard`, stale],
      ["POST", `/admin/blog/${post.id}/unpublish`, stale],
      ["POST", `/admin/blog/${post.id}/duplicate`, stale],
      ["DELETE", `/admin/blog/${post.id}`, stale],
    ] as const) {
      const res = await call(method, path, body);
      expect(res.status, `${method} ${path}`).toBe(409);
      expect((await errorOf(res)).code, `${method} ${path}`).toBe("version_conflict");
    }
    expect(await rowOf(post.id)).toEqual(before);
    expect(await db.select().from(blogPost)).toHaveLength(1);
  });

  it("[BLG-020] an unknown id answers 404 not_found on every id route", async () => {
    const v = { version: 1 };
    for (const [method, path, body] of [
      ["GET", `/admin/blog/${UNKNOWN_ID}`],
      ["PUT", `/admin/blog/${UNKNOWN_ID}/draft`, { ...v, post: input(await create(), {}) }],
      ["POST", `/admin/blog/${UNKNOWN_ID}/publish`, v],
      [
        "POST",
        `/admin/blog/${UNKNOWN_ID}/schedule`,
        { ...v, at: new Date(Date.now() + 60 * MINUTE).toISOString() },
      ],
      ["POST", `/admin/blog/${UNKNOWN_ID}/unschedule`, v],
      ["POST", `/admin/blog/${UNKNOWN_ID}/discard`, v],
      ["POST", `/admin/blog/${UNKNOWN_ID}/unpublish`, v],
      ["POST", `/admin/blog/${UNKNOWN_ID}/duplicate`, v],
      ["DELETE", `/admin/blog/${UNKNOWN_ID}`, v],
    ] as const) {
      const res = await call(method, path, body);
      expect(res.status, `${method} ${path}`).toBe(404);
      expect((await errorOf(res)).code, `${method} ${path}`).toBe("not_found");
    }
  });

  it("[BLG-020] refused writes answer 400 with field paths and 409 slug_taken at slug", async () => {
    const empty = await create();
    // Publish with nothing written: the blocking checks, each at its field.
    const blocked = await call("POST", `/admin/blog/${empty.id}/publish`, { version: 1 });
    expect(blocked.status).toBe(400);
    const issues = (await errorOf(blocked)).issues?.map((issue) => issue.path.join("."));
    expect(issues).toEqual(expect.arrayContaining(["title", "excerpt", "body"]));

    const post = await save(empty);
    const soon = await call("POST", `/admin/blog/${post.id}/schedule`, {
      version: post.version,
      at: new Date(Date.now() + 30_000).toISOString(),
    });
    expect(soon.status).toBe(400);
    expect((await errorOf(soon)).issues?.map((issue) => issue.path.join("."))).toEqual(["at"]);

    const wrongState = await call("POST", `/admin/blog/${post.id}/unschedule`, {
      version: post.version,
    });
    expect(wrongState.status).toBe(400);
    expect((await errorOf(wrongState)).issues?.map((issue) => issue.path)).toEqual([[]]);

    const invalid = await call("PUT", `/admin/blog/${post.id}/draft`, {
      version: post.version,
      post: input(post, { title: "x".repeat(121), tags: ["A", "a"] }),
    });
    expect(invalid.status).toBe(400);
    expect((await errorOf(invalid)).issues?.map((issue) => issue.path.join("."))).toEqual(
      expect.arrayContaining(["post.title", "post.tags.1"]),
    );

    await published({ slug: "taken" });
    const live = await action(await save(await create(), { slug: "other" }), "publish");
    const renamed = await save(live, { slug: "taken" });
    const clash = await call("POST", `/admin/blog/${live.id}/publish`, {
      version: renamed.version,
    });
    expect(clash.status).toBe(409);
    const error = await errorOf(clash);
    expect(error.code).toBe("slug_taken");
    expect(error.issues?.map((issue) => issue.path.join("."))).toEqual(["slug"]);

    const current = (await rowOf(live.id))!;
    const twice = await call("POST", `/admin/blog/${live.id}/schedule`, {
      version: current.version,
      at: new Date(Date.now() + 60 * MINUTE).toISOString(),
    });
    expect(twice.status).toBe(409);
    expect((await errorOf(twice)).code).toBe("already_published");
  });

  it("[BLG-020] the list's tabs, search, counts and cursor pages of 20", async () => {
    const t0 = Date.now() - 400 * MINUTE;
    const rows = Array.from({ length: 23 }, (_, i) => ({
      slug: `post-${i}`,
      status: "published" as const,
      title: i === 7 ? "Design tokens at scale" : `Post ${i}`,
      excerpt: "Excerpt.",
      body: doc("Text"),
      tags: i === 3 ? ["Zustand"] : [],
      publishedAt: new Date(t0 + i * MINUTE),
      firstPublishedAt: new Date(t0 + i * MINUTE),
    }));
    await db.insert(blogPost).values([
      ...rows,
      {
        slug: "later",
        status: "scheduled" as const,
        title: "Later",
        body: doc("Text"),
        publishedAt: new Date(Date.now() + 60 * MINUTE),
        scheduledAt: new Date(Date.now() + 60 * MINUTE),
      },
      { slug: "draft-one", title: "A draft", body: doc("Text") },
    ]);
    const list = async (query: string) =>
      json<AdminPostList>(await call("GET", `/admin/blog${query}`));

    const all = await list("");
    expect(all.counts).toEqual({ all: 25, published: 23, scheduled: 1, drafts: 1 });
    expect(all.items).toHaveLength(20);
    expect(all.items[0]?.title).toBe("Later");
    expect(all.remaining).toBe(5);
    expect(all.nextCursor).not.toBeNull();
    const next = await list(`?cursor=${encodeURIComponent(all.nextCursor!)}`);
    expect(next.items).toHaveLength(5);
    expect(next.remaining).toBe(0);
    expect(next.nextCursor).toBeNull();
    expect(new Set([...all.items, ...next.items].map((item) => item.id)).size).toBe(25);

    expect((await list("?tab=drafts")).items.map((item) => item.title)).toEqual(["A draft"]);
    expect((await list("?tab=scheduled")).items.map((item) => item.title)).toEqual(["Later"]);
    const search = await list("?q=DESIGN");
    expect(search.items.map((item) => item.title)).toEqual(["Design tokens at scale"]);
    // The tab counts are totals; the search does not narrow them.
    expect(search.counts.all).toBe(25);
    expect((await list("?q=zustand")).items.map((item) => item.slug)).toEqual(["post-3"]);
  });

  it("[BLG-020] GET /api/admin/blog promotes due scheduled posts before it answers", async () => {
    const at = new Date(Date.now() - MINUTE);
    const [due] = await db
      .insert(blogPost)
      .values({
        slug: "due",
        status: "scheduled",
        title: "Due",
        body: doc("Text"),
        publishedAt: at,
        scheduledAt: at,
      })
      .returning();
    const list = await json<AdminPostList>(await call("GET", "/admin/blog"));
    expect(list.items.map((item) => [item.slug, item.status])).toEqual([["due", "published"]]);
    expect(list.counts).toMatchObject({ published: 1, scheduled: 0 });
    expect((await rowOf(due!.id))?.status).toBe("published");
  });

  it("[BLG-020] schedule, unschedule, discard, move to drafts, duplicate and delete through the API", async () => {
    const post = await save(await create(), { title: "Scheduled one", slug: "scheduled-one" });
    const at = new Date(Date.now() + 60 * MINUTE);
    const scheduled = await action(post, "schedule", { at: at.toISOString() });
    expect(scheduled).toMatchObject({ status: "scheduled", scheduledAt: at.toISOString() });
    const back = await action(scheduled, "unschedule");
    expect(back.status).toBe("draft");

    const live = await published({ title: "Live", slug: "live", pinned: true });
    const edited = await save(live, { title: "Live, edited" });
    const discarded = await action(edited, "discard");
    expect(discarded).toMatchObject({ hasDraft: false, editing: { title: "Live" } });
    const moved = await action(discarded, "unpublish");
    expect(moved).toMatchObject({ status: "draft", editing: { title: "Live" } });
    expect((await rowOf(moved.id))?.pinned).toBe(false);

    const copy = await call("POST", `/admin/blog/${moved.id}/duplicate`, {
      version: moved.version,
    });
    expect(copy.status).toBe(201);
    expect((await json<{ post: AdminPost }>(copy)).post).toMatchObject({
      status: "draft",
      editing: { title: "Live (copy)" },
    });

    const removed = await call("DELETE", `/admin/blog/${moved.id}`, { version: moved.version });
    expect(removed.status).toBe(200);
    expect(await removed.json()).toEqual({ ok: true });
    expect(await rowOf(moved.id)).toBeUndefined();
  });

  it("[BLG-004] the first draft save stores the browser time zone as the site time zone, later ones never change it", async () => {
    const settingsVersion = async () =>
      (await db.select().from(siteSettings).where(eq(siteSettings.id, 1)))[0];
    const before = await settingsVersion();
    expect(before?.timeZone).toBeNull();
    // An unknown zone never fails the autosave and stores nothing.
    const unknown = await call("PUT", `/admin/blog/${(await create()).id}/draft`, {
      version: 1,
      post: input(await create()),
      timeZone: "Mars/Olympus",
    });
    expect(unknown.status).toBe(200);
    expect((await settingsVersion())?.timeZone).toBeNull();
    const post = await save(await create(), {}, { timeZone: "europe/berlin" });
    const after = await settingsVersion();
    // Stored in its canonical spelling, outside the Settings editor's version.
    expect(after?.timeZone).toBe("Europe/Berlin");
    expect(after?.version).toBe(before?.version);
    expect(revalidatedTags).toEqual(["site-settings"]);
    await save(post, { title: "Again" }, { timeZone: "Asia/Dhaka" });
    expect((await settingsVersion())?.timeZone).toBe("Europe/Berlin");
    const { readSiteTimeZone } = await import("@/features/site-settings");
    expect(await readSiteTimeZone(db)).toBe("Europe/Berlin");
  });

  it("[BLG-021] the public routes answer allow-listed payloads; a draft, a future scheduled post and an unknown slug are 404, an old slug 308", async () => {
    const inline = "uploads/2026/00000000-0000-4000-8000-0000000000d1-w1600.webp";
    const live = await published({
      title: "Design tokens",
      slug: "design-tokens",
      tags: ["Design Systems"],
      body: doc(words(450), [inline]),
    });
    // A published slug change keeps the old slug as a redirect (BLG-010).
    await action(
      await save(live, {
        slug: "design-tokens-at-scale",
        tags: ["Design Systems"],
        body: doc(words(450), [inline]),
      }),
      "publish",
    );
    await save(await create(), { title: "Only a draft", slug: "only-a-draft" });
    const ahead = await save(await create(), { title: "Ahead", slug: "ahead" });
    await action(ahead, "schedule", { at: new Date(Date.now() + 60 * MINUTE).toISOString() });

    const res = await call("GET", "/blog", undefined, {});
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe(
      "public, s-maxage=60, stale-while-revalidate=300",
    );
    const body = await json<{
      posts: Record<string, unknown>[];
      page: number;
      pageCount: number;
      tags: { name: string; slug: string }[];
    }>(res);
    expect(body.posts.map((post) => post.slug)).toEqual(["design-tokens-at-scale"]);
    expect(Object.keys(body.posts[0]!).sort()).toEqual([
      "cover",
      "excerpt",
      "pinned",
      "publishedAt",
      "readingMinutes",
      "showOnHomepage",
      "slug",
      "tags",
      "title",
    ]);
    expect(body.posts[0]).toMatchObject({ readingMinutes: 3, tags: ["Design Systems"] });
    expect([body.page, body.pageCount]).toEqual([1, 1]);
    expect(body.tags).toEqual([{ name: "Design Systems", slug: "design-systems" }]);
    expect(
      (
        await json<{ posts: unknown[] }>(
          await call("GET", "/blog?tag=design-systems&page=1", undefined, {}),
        )
      ).posts,
    ).toHaveLength(1);

    const detail = await call("GET", "/blog/design-tokens-at-scale", undefined, {});
    expect(detail.status).toBe(200);
    expect(detail.headers.get("cache-control")).toBe(
      "public, s-maxage=60, stale-while-revalidate=300",
    );
    const raw = await detail.text();
    expect(Object.keys(JSON.parse(raw) as object).sort()).toEqual([
      "body",
      "cover",
      "coverAlt",
      "excerpt",
      "metaDescription",
      "metaTitle",
      "ogImage",
      "pinned",
      "publishedAt",
      "readingMinutes",
      "showOnHomepage",
      "slug",
      "tags",
      "title",
    ]);
    expect(raw).not.toContain(live.id);
    expect(raw).toContain(`${MEDIA}/${inline}`);
    expect(raw.split(inline).length - 1).toBe(1);

    for (const slug of ["only-a-draft", "ahead", "never-existed"]) {
      const missing = await call("GET", `/blog/${slug}`, undefined, {});
      expect(missing.status, slug).toBe(404);
      expect(missing.headers.get("cache-control"), slug).toBe("no-store");
    }
    const old = await call("GET", "/blog/design-tokens", undefined, {});
    expect(old.status).toBe(308);
    expect(old.headers.get("location")).toBe("/api/blog/design-tokens-at-scale");
    expect(old.headers.get("cache-control")).toBe("no-store");
  });

  it("[BLG-008] the public API shows a due scheduled post without a write and never a draft, a future scheduled or a deleted post", async () => {
    const start = Date.now();
    await published({ title: "Live", slug: "live" });
    await save(await create(), { title: "Draft", slug: "draft" });
    const later = await save(await create(), { title: "Later", slug: "later" });
    await action(later, "schedule", { at: new Date(start + 60 * MINUTE).toISOString() });
    const soon = await save(await create(), { title: "Soon", slug: "soon" });
    await action(soon, "schedule", { at: new Date(start + 2 * MINUTE).toISOString() });
    const gone = await published({ title: "Gone", slug: "gone" });
    const removed = await call("DELETE", `/admin/blog/${gone.id}`, { version: gone.version });
    expect(removed.status).toBe(200);

    const slugs = async () =>
      (await json<{ posts: { slug: string }[] }>(await call("GET", "/blog", undefined, {}))).posts
        .map((post) => post.slug)
        .sort();
    expect(await slugs()).toEqual(["live"]);
    expect((await call("GET", "/blog/soon", undefined, {})).status).toBe(404);

    // The clock passes the schedule; no write happens in between.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(start + 3 * MINUTE);
    expect(await slugs()).toEqual(["live", "soon"]);
    expect((await call("GET", "/blog/soon", undefined, {})).status).toBe(200);
    for (const slug of ["draft", "later", "gone"]) {
      expect((await call("GET", `/blog/${slug}`, undefined, {})).status, slug).toBe(404);
    }
    expect((await rowOf(soon.id))?.status).toBe("scheduled");
  });

  it("[BLG-013] the process route turns a cover, an inline image and a share image into their variants", async () => {
    const cover = "uploads/2026/00000000-0000-4000-8000-000000000101.png";
    const inline = "uploads/2026/00000000-0000-4000-8000-000000000102.jpg";
    const og = "uploads/2026/00000000-0000-4000-8000-000000000103.webp";
    await storage.put(cover, await png(1600, 900), "image/png");
    await storage.put(inline, await png(800, 600), "image/png");
    await storage.put(og, await png(1400, 900), "image/png");
    const process = async (kind: string, key: string) =>
      call("POST", "/admin/blog/media/process", { kind, key });

    const c = await process("cover", cover);
    expect(c.status).toBe(200);
    const coverResult = await json<{ key: string; variants: { key: string; width: number }[] }>(c);
    expect(coverResult.variants.map((v) => [v.key.replace(/^.*-/, ""), v.width])).toEqual([
      ["w480.webp", 480],
      ["w960.webp", 960],
      ["w1600.webp", 1600],
    ]);
    expect(coverResult.key).toMatch(/-w1600\.webp$/);
    // The original is removed once its variants exist.
    expect(storage.objects.has(cover)).toBe(false);

    const i = await json<{ variants: { width: number }[] }>(await process("inline", inline));
    // No upscaling: an 800 px inline image keeps its width for the wider variants.
    expect(i.variants.map((v) => v.width)).toEqual([480, 800, 800]);

    const o = await json<{ key: string; variants: { width: number; height: number }[] }>(
      await process("og", og),
    );
    expect(o.key).toMatch(/-og\.webp$/);
    expect(o.variants.map((v) => [v.width, v.height])).toEqual([[1200, 630]]);
    expect(processed).toEqual([ownerId, ownerId, ownerId]);
  });

  it("[BLG-013] a cover under 1200 px and an SVG behind a raster name answer 400 invalid_media and are deleted", async () => {
    const narrow = "uploads/2026/00000000-0000-4000-8000-000000000104.png";
    await storage.put(narrow, await png(1000, 800), "image/png");
    const small = await call("POST", "/admin/blog/media/process", { kind: "cover", key: narrow });
    expect(small.status).toBe(400);
    const error = (await small.json()) as { error: { code: string; message: string } };
    expect(error.error).toMatchObject({
      code: "invalid_media",
      message: "Use an image at least 1200 px wide",
    });
    expect(storage.objects.has(narrow)).toBe(false);

    const spoofed = "uploads/2026/00000000-0000-4000-8000-000000000105.png";
    await storage.put(
      spoofed,
      new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'),
      "image/png",
    );
    const svg = await call("POST", "/admin/blog/media/process", { kind: "inline", key: spoofed });
    expect(svg.status).toBe(400);
    expect((await errorOf(svg)).code).toBe("invalid_media");
    expect(storage.objects.has(spoofed)).toBe(false);
  });

  it("[BLG-014] process and presign answer 409 storage_not_configured without spending a budget", async () => {
    const unconfigured = createApp({
      auth: () => auth,
      settings: { db: () => db },
      storage: {
        getStorage: async () => {
          throw new StorageNotConfiguredError();
        },
      },
      blog: {
        db: () => db,
        getStorage: async () => {
          throw new StorageNotConfiguredError();
        },
      },
    });
    const process = await unconfigured.request(`${BASE}/api/admin/blog/media/process`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        kind: "cover",
        key: "uploads/2026/00000000-0000-4000-8000-000000000106.png",
      }),
    });
    expect(process.status).toBe(409);
    expect((await errorOf(process)).code).toBe("storage_not_configured");
    const presign = await unconfigured.request(`${BASE}/api/admin/storage/presign`, {
      method: "POST",
      headers,
      body: JSON.stringify({ contentType: "image/png", size: 1000 }),
    });
    expect(presign.status).toBe(409);
    expect((await errorOf(presign)).code).toBe("storage_not_configured");
    const rows = await db.select().from(rateLimitTable);
    expect(rows.filter((r) => r.key === ownerId)).toEqual([]);
  });

  it("[BLG-014] the process route spends the real mediaProcess bucket and answers 429 with Retry-After once it is spent", async () => {
    const realLimits = createApp({
      auth: () => auth,
      settings: { db: () => db },
      blog: { db: () => db, getStorage: async () => storage },
    });
    const process = (key: string) =>
      realLimits.request(`${BASE}/api/admin/blog/media/process`, {
        method: "POST",
        headers,
        body: JSON.stringify({ kind: "inline", key }),
      });
    const key = "uploads/2026/00000000-0000-4000-8000-000000000107.png";
    await storage.put(key, await png(600, 400), "image/png");
    expect((await process(key)).status).toBe(200);
    const rows = await db.select().from(rateLimitTable);
    expect(rows.find((r) => r.name === "media-process" && r.key === ownerId)?.count).toBe(1);
    expect(rows.find((r) => r.name === "upload" && r.key === ownerId)).toBeUndefined();
    // Spend the rest of the shared 30-per-hour budget, then one more call is refused.
    await db.execute(
      sql`update rate_limit set count = 30 where name = 'media-process' and key = ${ownerId}`,
    );
    const refused = await process("uploads/2026/00000000-0000-4000-8000-000000000108.png");
    expect(refused.status).toBe(429);
    expect((await errorOf(refused)).code).toBe("rate_limited");
    const retryAfter = Number(refused.headers.get("retry-after"));
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(3600);
  });
});
