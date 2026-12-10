import { describe, expect, it, vi } from "vitest";
import type { Auth } from "@/features/auth";
import { listAdminRoutes, ownerAuthDouble } from "@/features/auth/testing";
import type { RichTextDoc } from "@/shared/lib/rich-text/types";
import { StorageNotConfiguredError } from "@/server/errors";
import type { PostSlugResolution } from "../server/queries";
import type { PublicPostDetail, PublicPostEntry } from "../schemas/post";

vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: () => {},
  revalidatePath: () => {},
}));

const { createApp } = await import("@/server/app");
const { BLOG_DRAFT_MAX_BODY_BYTES, BLOG_MAX_BODY_BYTES, PUBLIC_BLOG_CACHE_CONTROL } =
  await import("../api/blog-routes");

const BASE = "http://localhost:3000";
const ID = "00000000-0000-4000-8000-000000000001";
const MEDIA = "https://media.example";
const INLINE = "uploads/2026/00000000-0000-4000-8000-0000000000d1-w1600.webp";

/** An auth double: `owner` decides whether a finished-second-factor owner session exists. Never touches a database. */
function fakeAuth(owner: boolean): () => Auth {
  const auth = {
    api: {
      getSession: async () => ({
        headers: new Headers(),
        response: owner
          ? { user: { id: "owner-1", email: "owner@example.com", twoFactorEnabled: true } }
          : null,
      }),
    },
    $context: Promise.resolve({
      trustedOrigins: [],
      isTrustedOrigin: (origin: string) => origin === BASE,
    }),
  } as unknown as Auth;
  ownerAuthDouble(auth, BASE);
  return () => auth;
}

const neverCalled = () => {
  throw new Error("auth must not be resolved while listing routes");
};

/** A database resolver that fails the test if a route reaches it. */
const noDb = () => {
  throw new Error("this request must not reach the database");
};

/** Every admin blog route with a representative body. */
const ADMIN_ROUTES: { method: string; path: string; body?: unknown }[] = [
  { method: "GET", path: "/api/admin/blog" },
  { method: "POST", path: "/api/admin/blog", body: {} },
  { method: "GET", path: "/api/admin/blog/tags" },
  { method: "POST", path: "/api/admin/blog/media/process", body: { kind: "cover", key: "x" } },
  { method: "GET", path: `/api/admin/blog/${ID}` },
  { method: "DELETE", path: `/api/admin/blog/${ID}`, body: { version: 1 } },
  { method: "PUT", path: `/api/admin/blog/${ID}/draft`, body: { version: 1 } },
  { method: "POST", path: `/api/admin/blog/${ID}/publish`, body: { version: 1 } },
  {
    method: "POST",
    path: `/api/admin/blog/${ID}/schedule`,
    body: { version: 1, at: "2030-01-01T09:00:00Z" },
  },
  { method: "POST", path: `/api/admin/blog/${ID}/unschedule`, body: { version: 1 } },
  { method: "POST", path: `/api/admin/blog/${ID}/discard`, body: { version: 1 } },
  { method: "POST", path: `/api/admin/blog/${ID}/unpublish`, body: { version: 1 } },
  { method: "POST", path: `/api/admin/blog/${ID}/duplicate`, body: { version: 1 } },
];

const ID_ROUTES = ADMIN_ROUTES.filter((route) => route.path.includes(ID));

function request(
  app: ReturnType<typeof createApp>,
  route: { method: string; path: string; body?: unknown },
  headers: Record<string, string> = {},
) {
  return app.request(`${BASE}${route.path}`, {
    method: route.method,
    headers: { "Content-Type": "application/json", Origin: BASE, ...headers },
    body: route.body === undefined ? undefined : JSON.stringify(route.body),
  });
}

type ErrorBody = { error: { code: string; message: string; issues?: { path: string[] }[] } };
const errorOf = async (res: Response) => ((await res.json()) as ErrorBody).error;

const paragraph = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });

function entry(overrides: Partial<PublicPostEntry> = {}): PublicPostEntry {
  return {
    slug: "design-tokens",
    title: "Design tokens at scale",
    excerpt: "How we ship tokens.",
    publishedAt: "2026-11-12T12:00:00.000Z",
    readingMinutes: 6,
    tags: ["Design Systems"],
    cover: {
      url: `${MEDIA}/uploads/2026/c-w1600.webp`,
      variants: [{ url: `${MEDIA}/uploads/2026/c-w480.webp`, width: 480, height: 320 }],
    },
    pinned: false,
    showOnHomepage: true,
    updatedAt: "2026-11-13T08:00:00.000Z",
    wordCount: 1100,
    ...overrides,
  };
}

function detail(overrides: Partial<PublicPostDetail> = {}): PublicPostDetail {
  return {
    ...entry(),
    body: {
      type: "doc",
      content: [
        paragraph("Body text"),
        {
          type: "image",
          attrs: { src: INLINE, alt: "Flow", width: 1600, height: 900, decorative: false },
        },
      ],
    } as RichTextDoc,
    coverAlt: "A cover",
    metaTitle: "",
    metaDescription: "",
    ogImage: null,
    mediaBaseUrl: MEDIA,
    ...overrides,
  };
}

const LIST_ITEM_KEYS = [
  "cover",
  "excerpt",
  "pinned",
  "publishedAt",
  "readingMinutes",
  "showOnHomepage",
  "slug",
  "tags",
  "title",
];
const DETAIL_KEYS = [
  ...LIST_ITEM_KEYS,
  "body",
  "coverAlt",
  "metaDescription",
  "metaTitle",
  "ogImage",
].sort();

/** A maximal post (BLG-009 at every limit): 50,000 Bengali characters over the 5,000-node cap, with marks. */
function maximalPost() {
  const bn = "অ";
  const content: unknown[] = [];
  // 99 images with 500-character alt texts (block nodes).
  for (let i = 0; i < 99; i++) {
    content.push({
      type: "image",
      attrs: {
        src: `uploads/2026/00000000-0000-4000-8000-${String(i).padStart(12, "0")}-w1600.webp`,
        alt: bn.repeat(500),
        width: 1600,
        height: 900,
        decorative: false,
      },
    });
  }
  // 100 paragraphs of 47 marked text nodes each: 1 doc + 99 images + 100 paragraphs + 4,700 texts = 4,900 nodes.
  for (let p = 0; p < 100; p++) {
    const texts = [];
    for (let t = 0; t < 47; t++) {
      texts.push({
        type: "text",
        text: bn.repeat(10),
        marks: [
          { type: "link", attrs: { href: `https://example.com/${"a".repeat(80)}` } },
          { type: "bold" },
          { type: "italic" },
          { type: "underline" },
        ],
      });
    }
    content.push({ type: "paragraph", content: texts });
  }
  return {
    title: bn.repeat(120),
    excerpt: bn.repeat(160),
    body: { type: "doc", content },
    tags: ["ক", "খ", "গ", "ঘ", "ঙ"].map((c) => c.repeat(30)),
    coverKey: null,
    coverVariants: [],
    coverAlt: bn.repeat(200),
    pinned: false,
    showOnHomepage: true,
    metaTitle: bn.repeat(60),
    metaDescription: bn.repeat(160),
    ogImageKey: null,
    slug: "a".repeat(80),
    publishDate: null,
  };
}

describe("blog API (no database)", () => {
  it("[BLG-020] every admin blog route answers 401 without an owner session", async () => {
    const app = createApp({ auth: fakeAuth(false), blog: { db: noDb } });
    for (const route of ADMIN_ROUTES) {
      const res = await request(app, route);
      expect(res.status, `${route.method} ${route.path}`).toBe(401);
      expect((await errorOf(res)).code).toBe("unauthorized");
    }
  });

  it("[BLG-020] admin blog writes from an untrusted origin answer 403", async () => {
    const app = createApp({ auth: fakeAuth(true), blog: { db: noDb } });
    for (const route of ADMIN_ROUTES.filter((r) => r.method !== "GET")) {
      const res = await request(app, route, { Origin: "https://evil.example" });
      expect(res.status, `${route.method} ${route.path}`).toBe(403);
      expect((await errorOf(res)).code).toBe("forbidden");
    }
  });

  it("[BLG-020] an id that is not a uuid answers 404 not_found on every id route without reading", async () => {
    const app = createApp({ auth: fakeAuth(true), blog: { db: noDb } });
    for (const route of ID_ROUTES) {
      const res = await request(app, { ...route, path: route.path.replace(ID, "not-a-uuid") });
      expect(res.status, `${route.method} ${route.path}`).toBe(404);
      expect((await errorOf(res)).code).toBe("not_found");
    }
  });

  it("[BLG-020] a body over 1 MB answers 413 payload_too_large before validation on every write", async () => {
    expect(BLOG_MAX_BODY_BYTES).toBe(1024 * 1024);
    const app = createApp({ auth: fakeAuth(true), blog: { db: noDb } });
    const huge = { version: 1, post: { title: "x".repeat(1024 * 1024) } };
    for (const route of ADMIN_ROUTES.filter(
      (r) => r.method !== "GET" && !r.path.endsWith("/draft"),
    )) {
      const res = await request(app, { ...route, body: huge });
      expect(res.status, `${route.method} ${route.path}`).toBe(413);
      expect((await errorOf(res)).code).toBe("payload_too_large");
    }
  });

  it("[BLG-020] the draft save takes a maximal post and answers 413 only over its 2 MB cap", async () => {
    expect(BLOG_DRAFT_MAX_BODY_BYTES).toBe(2 * 1024 * 1024);
    const { postDraftInputSchema } = await import("../schemas/post");
    expect(postDraftInputSchema.safeParse({ version: 1, post: maximalPost() }).success).toBe(true);
    const maximal = JSON.stringify({ version: 1, post: maximalPost() });
    const size = new TextEncoder().encode(maximal).byteLength;
    // The heavily formatted maximal post does not fit the 1 MB of the other routes, so the draft route has more.
    expect(size).toBeGreaterThan(BLOG_MAX_BODY_BYTES);
    expect(size).toBeLessThan(BLOG_DRAFT_MAX_BODY_BYTES);
    const app = createApp({ auth: fakeAuth(true), blog: { db: noDb } });
    const path = `/api/admin/blog/${ID}/draft`;
    // Over the cap: refused before parsing, without a Content-Length too.
    const chunk = new TextEncoder().encode("x".repeat(512 * 1024));
    let sent = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (sent >= 5) return controller.close();
        sent += 1;
        controller.enqueue(chunk);
      },
    });
    const over = await app.request(`${BASE}${path}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Origin: BASE },
      body,
      // @ts-expect-error -- Node's fetch needs `duplex` for a streamed body
      duplex: "half",
    });
    expect(over.status).toBe(413);
    expect((await errorOf(over)).code).toBe("payload_too_large");
  });

  it("[BLG-020] a maximal post sent to the draft save passes the body cap and reaches the save", async () => {
    let reached = false;
    const app = createApp({
      auth: fakeAuth(true),
      blog: {
        db: () => {
          reached = true;
          throw new Error("stop at the database");
        },
      },
    });
    const res = await request(app, {
      method: "PUT",
      path: `/api/admin/blog/${ID}/draft`,
      body: { version: 1, post: maximalPost() },
    });
    // Not 413: the body (about 1.4 MB) was read, validated and handed to the service.
    expect(res.status).not.toBe(413);
    expect(reached).toBe(true);
  });

  it("[BLG-004] an unknown time zone never fails the draft save at the API", async () => {
    let reached = false;
    const app = createApp({
      auth: fakeAuth(true),
      blog: {
        db: () => {
          reached = true;
          throw new Error("stop at the database");
        },
      },
    });
    const res = await request(app, {
      method: "PUT",
      path: `/api/admin/blog/${ID}/draft`,
      body: { version: 1, post: maximalPost(), timeZone: "Mars/Olympus" },
    });
    expect(res.status).not.toBe(400);
    expect(reached).toBe(true);
  });

  it("[BLG-020] a draft body over the 5,000-node cap answers 400 at post.body with the node cap message", async () => {
    const app = createApp({ auth: fakeAuth(true), blog: { db: noDb } });
    const post = maximalPost();
    post.body.content.push(...Array.from({ length: 200 }, () => paragraph("one more")));
    const res = await request(app, {
      method: "PUT",
      path: `/api/admin/blog/${ID}/draft`,
      body: { version: 1, post },
    });
    expect(res.status).toBe(400);
    const error = await errorOf(res);
    expect(error.code).toBe("validation_failed");
    expect(error.issues).toContainEqual({
      path: ["post", "body"],
      message: "Rich text has more than 5000 nodes",
    });
  });

  it("[BLG-020] invalid bodies answer 400 validation_failed with field paths", async () => {
    const app = createApp({ auth: fakeAuth(true), blog: { db: noDb } });
    const post = { ...maximalPost(), title: "x".repeat(121), tags: ["A", "a"], slug: "Bad Slug" };
    const cases: [string, string, unknown, string[]][] = [
      [
        "PUT",
        `/api/admin/blog/${ID}/draft`,
        { version: 1, post },
        ["post.title", "post.slug", "post.tags.1"],
      ],
      [
        "PUT",
        `/api/admin/blog/${ID}/draft`,
        // Only the length is bounded at the API; an unknown zone is ignored, never refused (BLG-004).
        { version: 1, post: maximalPost(), timeZone: "x".repeat(65) },
        ["timeZone"],
      ],
      ["POST", `/api/admin/blog/${ID}/publish`, { version: "1" }, ["version"]],
      ["POST", `/api/admin/blog/${ID}/schedule`, { version: 1, at: "tomorrow" }, ["at"]],
      ["POST", `/api/admin/blog/${ID}/duplicate`, {}, ["version"]],
      [
        "POST",
        "/api/admin/blog/media/process",
        { kind: "cover", key: "uploads/2026/x.svg" },
        ["key"],
      ],
      ["POST", "/api/admin/blog/media/process", { kind: "banner", key: "x" }, ["kind", "key"]],
    ];
    for (const [method, path, body, paths] of cases) {
      const res = await request(app, { method, path, body });
      expect(res.status, `${method} ${path}`).toBe(400);
      const error = await errorOf(res);
      expect(error.code).toBe("validation_failed");
      const found = error.issues?.map((issue) => issue.path.join("."));
      for (const expected of paths) expect(found, `${method} ${path}`).toContain(expected);
    }
    const list = await request(app, { method: "GET", path: "/api/admin/blog?tab=archived" });
    expect(list.status).toBe(400);
    expect((await errorOf(list)).issues?.map((issue) => issue.path.join("."))).toEqual(["tab"]);
  });

  it("[BLG-020] the route table lists every admin blog route as owner-only", () => {
    const routes = listAdminRoutes(createApp({ auth: neverCalled }));
    const blog = routes.filter((r) => r.path.startsWith("/api/admin/blog"));
    const expected = [
      "GET /api/admin/blog",
      "POST /api/admin/blog",
      "GET /api/admin/blog/tags",
      "POST /api/admin/blog/media/process",
      "GET /api/admin/blog/:id",
      "DELETE /api/admin/blog/:id",
      "PUT /api/admin/blog/:id/draft",
      "POST /api/admin/blog/:id/publish",
      "POST /api/admin/blog/:id/schedule",
      "POST /api/admin/blog/:id/unschedule",
      "POST /api/admin/blog/:id/discard",
      "POST /api/admin/blog/:id/unpublish",
      "POST /api/admin/blog/:id/duplicate",
    ];
    for (const entry of expected) {
      const [method, path] = entry.split(" ");
      expect(blog, entry).toContainEqual({ method, path, guarded: true });
    }
    expect(blog).toHaveLength(expected.length);
  });

  it("[BLG-014] process answers 409 storage_not_configured without spending the mediaProcess budget", async () => {
    const rateLimit = vi.fn(async () => ({ ok: true as const }));
    const app = createApp({
      auth: fakeAuth(true),
      blog: {
        db: noDb,
        rateLimit,
        getStorage: async () => {
          throw new StorageNotConfiguredError();
        },
      },
    });
    const res = await request(app, {
      method: "POST",
      path: "/api/admin/blog/media/process",
      body: { kind: "cover", key: "uploads/2026/00000000-0000-4000-8000-000000000105.png" },
    });
    expect(res.status).toBe(409);
    expect((await errorOf(res)).code).toBe("storage_not_configured");
    expect(rateLimit).not.toHaveBeenCalled();
  });

  it("[BLG-014] a spent mediaProcess budget answers 429 rate_limited with Retry-After before processing", async () => {
    // A driver whose every method fails the test: a refused call never processes anything.
    const untouched = new Proxy(
      {},
      {
        // Not a thenable (`await` reads `then`); every other member fails.
        get: (_target, name) =>
          name === "then"
            ? undefined
            : () => {
                throw new Error("a rate-limited call must not process");
              },
      },
    );
    const app = createApp({
      auth: fakeAuth(true),
      blog: {
        db: noDb,
        rateLimit: async () => ({ ok: false as const, retryAfterSeconds: 120 }),
        getStorage: async () => untouched as never,
      },
    });
    const res = await request(app, {
      method: "POST",
      path: "/api/admin/blog/media/process",
      body: { kind: "inline", key: "uploads/2026/00000000-0000-4000-8000-000000000106.png" },
    });
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("120");
    expect((await errorOf(res)).code).toBe("rate_limited");
  });

  it("[BLG-021] GET /api/blog answers the allow-listed list payload with the public cache header", async () => {
    const app = createApp({ blog: { getPublished: async () => [entry()] } });
    const res = await app.request(`${BASE}/api/blog`);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe(PUBLIC_BLOG_CACHE_CONTROL);
    expect(PUBLIC_BLOG_CACHE_CONTROL).toBe("public, s-maxage=60, stale-while-revalidate=300");
    const body = (await res.json()) as { posts: Record<string, unknown>[] };
    expect(Object.keys(body).sort()).toEqual(["page", "pageCount", "posts", "tags"]);
    expect(body.posts).toHaveLength(1);
    expect(Object.keys(body.posts[0]!).sort()).toEqual(LIST_ITEM_KEYS);
    expect(body.posts[0]).toEqual({
      slug: "design-tokens",
      title: "Design tokens at scale",
      excerpt: "How we ship tokens.",
      publishedAt: "2026-11-12T12:00:00.000Z",
      readingMinutes: 6,
      tags: ["Design Systems"],
      cover: entry().cover,
      pinned: false,
      showOnHomepage: true,
    });
  });

  it("[BLG-021] GET /api/blog/:slug answers the allow-listed detail with body images as public URLs", async () => {
    const app = createApp({
      blog: {
        resolveSlug: async (slug): Promise<PostSlugResolution> =>
          slug === "design-tokens" ? { status: "live", post: detail() } : { status: "missing" },
      },
    });
    const res = await app.request(`${BASE}/api/blog/design-tokens`);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe(PUBLIC_BLOG_CACHE_CONTROL);
    const raw = await res.text();
    const body = JSON.parse(raw) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(DETAIL_KEYS);
    for (const hidden of [
      "updatedAt",
      "wordCount",
      "mediaBaseUrl",
      "version",
      "status",
      "draft",
      "scheduledAt",
    ]) {
      expect(raw).not.toContain(hidden);
    }
    // The inline image appears only as its public URL, never as the bare key.
    expect(raw.split(INLINE).length - 1).toBe(1);
    expect(raw).toContain(`${MEDIA}/${INLINE}`);
  });

  it("[BLG-021] a body image without a public media URL is left out rather than exposing its key", async () => {
    const app = createApp({
      blog: { resolveSlug: async () => ({ status: "live", post: detail({ mediaBaseUrl: null }) }) },
    });
    const raw = await (await app.request(`${BASE}/api/blog/design-tokens`)).text();
    expect(raw).not.toContain(INLINE);
    expect(raw).toContain("Body text");
  });

  it("[BLG-021] the list pages by 6, filters by ?tag= and falls back to All and the last page", async () => {
    const posts = Array.from({ length: 8 }, (_, i) =>
      entry({
        slug: `post-${i + 1}`,
        pinned: i === 2,
        tags: i % 2 === 0 ? ["Performance", "Next.js"] : ["AI & Agents"],
        publishedAt: new Date(Date.UTC(2026, 10, 20 - i, 12)).toISOString(),
      }),
    );
    // Site order: the pinned post first, then newest first (what the cached read returns).
    const ordered = [posts[2]!, ...posts.filter((_, i) => i !== 2)];
    const app = createApp({ blog: { getPublished: async () => ordered } });
    const list = async (query: string) =>
      (await (await app.request(`${BASE}/api/blog${query}`)).json()) as {
        posts: { slug: string }[];
        page: number;
        pageCount: number;
        tags: { name: string; slug: string }[];
      };

    const first = await list("");
    expect(first.posts.map((p) => p.slug)).toEqual([
      "post-3",
      "post-1",
      "post-2",
      "post-4",
      "post-5",
      "post-6",
    ]);
    expect([first.page, first.pageCount]).toEqual([1, 2]);
    // Most used first, then by name.
    expect(first.tags).toEqual([
      { name: "AI & Agents", slug: expect.stringMatching(/^ai-agents-[0-9a-z]+$/) },
      { name: "Next.js", slug: expect.stringMatching(/^next-js-[0-9a-z]+$/) },
      { name: "Performance", slug: "performance" },
    ]);

    const second = await list("?page=2");
    expect(second.posts.map((p) => p.slug)).toEqual(["post-7", "post-8"]);
    expect((await list("?page=99")).page).toBe(2);
    expect((await list("?page=abc")).page).toBe(1);

    // A tag view is date order only: the pinned post is first on page 1 of All only.
    const tagged = await list("?tag=performance");
    expect(tagged.posts.map((p) => p.slug)).toEqual(["post-1", "post-3", "post-5", "post-7"]);
    expect(tagged.pageCount).toBe(1);
    const unknown = await list("?tag=nope");
    expect(unknown.posts.map((p) => p.slug)).toEqual(first.posts.map((p) => p.slug));
  });

  it("[BLG-021] an unknown, draft or not-yet-due slug answers 404 that is not cached", async () => {
    const app = createApp({ blog: { resolveSlug: async () => ({ status: "missing" }) } });
    const res = await app.request(`${BASE}/api/blog/draft-only`);
    expect(res.status).toBe(404);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect((await errorOf(res)).code).toBe("not_found");
  });

  it("[BLG-021] a malformed or reserved slug answers 404 without reading", async () => {
    const read = vi.fn(async (): Promise<PostSlugResolution> => ({ status: "missing" }));
    const app = createApp({ blog: { resolveSlug: read } });
    for (const slug of ["Not_A_Slug", "opengraph-image-1x2y3z", "a".repeat(81)]) {
      const res = await app.request(`${BASE}/api/blog/${slug}`);
      expect(res.status, slug).toBe(404);
      expect(res.headers.get("cache-control"), slug).toBe("no-store");
    }
    expect(read).not.toHaveBeenCalled();
  });

  it("[BLG-021] an old slug answers 308 to the current API URL, never cached", async () => {
    const app = createApp({
      blog: { resolveSlug: async () => ({ status: "redirect", slug: "design-tokens-at-scale" }) },
    });
    const res = await app.request(`${BASE}/api/blog/design-tokens`);
    expect(res.status).toBe(308);
    expect(res.headers.get("location")).toBe("/api/blog/design-tokens-at-scale");
    expect(res.headers.get("cache-control")).toBe("no-store");
  });
});
