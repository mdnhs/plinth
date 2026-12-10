import { describe, expect, it, vi } from "vitest";
import type { Auth } from "@/features/auth";
import { listAdminRoutes, ownerAuthDouble } from "@/features/auth/testing";
import { EMPTY_RICH_TEXT } from "@/shared/lib/rich-text/normalize";
import type { RichTextDoc } from "@/shared/lib/rich-text/types";
import type { PublicProject } from "../schemas/project";

vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: () => {},
  revalidatePath: () => {},
}));

const { createApp } = await import("@/server/app");
const { PUBLIC_PROJECTS_CACHE_CONTROL } = await import("../api/project-routes");
const { projectsListView } = await import("../server/public-view");

const BASE = "http://localhost:3000";
const ID = "00000000-0000-4000-8000-000000000001";
const MEDIA = "https://media.example";
const DETAIL_KEY = "uploads/2026/00000000-0000-4000-8000-0000000000d1-w1600.webp";

/** An auth double: `owner` decides whether a finished-TOTP owner session exists. Never touches a database. */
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

/** Every admin projects route with a representative body. */
const ADMIN_ROUTES: { method: string; path: string; body?: unknown }[] = [
  { method: "GET", path: "/api/admin/projects" },
  { method: "POST", path: "/api/admin/projects", body: {} },
  { method: "PUT", path: "/api/admin/projects/order", body: { ids: [], version: 0 } },
  { method: "POST", path: "/api/admin/projects/bulk", body: { action: "publish", items: [] } },
  { method: "POST", path: "/api/admin/projects/media/process", body: { kind: "cover", key: "x" } },
  { method: "GET", path: `/api/admin/projects/${ID}` },
  { method: "DELETE", path: `/api/admin/projects/${ID}`, body: { version: 1 } },
  { method: "PUT", path: `/api/admin/projects/${ID}/draft`, body: { version: 1 } },
  { method: "POST", path: `/api/admin/projects/${ID}/publish`, body: { version: 1 } },
  { method: "POST", path: `/api/admin/projects/${ID}/discard`, body: { version: 1 } },
  { method: "POST", path: `/api/admin/projects/${ID}/unpublish`, body: { version: 1 } },
  { method: "POST", path: `/api/admin/projects/${ID}/duplicate` },
];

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

const detailsWithImage: RichTextDoc = {
  type: "doc",
  content: [
    { type: "paragraph", content: [{ type: "text", text: "Case study" }] },
    {
      type: "image",
      attrs: { src: DETAIL_KEY, alt: "Flow", width: 1600, height: 1000, decorative: false },
    },
  ],
} as RichTextDoc;

function publicProject(overrides: Partial<PublicProject> = {}): PublicProject {
  return {
    id: ID,
    slug: "skyvoya",
    name: "Skyvoya",
    role: "Lead engineer",
    category: "Web apps",
    year: 2025,
    liveUrl: "https://skyvoya.example",
    repoUrl: null,
    featured: false,
    cover: { url: `${MEDIA}/cover-w1600.webp`, variants: [] },
    coverPattern: null,
    summary: "A booking app.",
    impact: "",
    details: structuredClone(EMPTY_RICH_TEXT),
    detailsText: "",
    stack: ["Next.js"],
    gallery: [],
    metaTitle: "",
    metaDescription: "",
    ogImageUrl: null,
    showOnHomepage: true,
    showCaseStudy: true,
    mediaBaseUrl: MEDIA,
    publishedAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-02-01T00:00:00.000Z",
    ...overrides,
  };
}

const photo = {
  id: "p1",
  url: `${MEDIA}/p1-w1600.webp`,
  variants: [],
  width: 10,
  height: 10,
  caption: "",
};

describe("projects API (no database)", () => {
  it("[PRJ-020] every admin projects route answers 401 without an owner session", async () => {
    const app = createApp({ auth: fakeAuth(false) });
    for (const route of ADMIN_ROUTES) {
      const res = await request(app, route);
      expect(res.status, `${route.method} ${route.path}`).toBe(401);
      expect((await res.json()).error.code).toBe("unauthorized");
    }
  });

  it("[PRJ-020] admin projects writes from an untrusted origin answer 403", async () => {
    const app = createApp({ auth: fakeAuth(true) });
    for (const route of ADMIN_ROUTES.filter((r) => r.method !== "GET")) {
      const res = await request(app, route, { Origin: "https://evil.example" });
      expect(res.status, `${route.method} ${route.path}`).toBe(403);
    }
  });

  it("[PRJ-020] an id that is not a uuid answers 404 not_found", async () => {
    const app = createApp({ auth: fakeAuth(true) });
    const res = await request(app, { method: "GET", path: "/api/admin/projects/not-a-uuid" });
    expect(res.status).toBe(404);
    expect((await res.json()).error.code).toBe("not_found");
  });

  it("[PRJ-020] a body over 1 MB answers 413 payload_too_large before validation on every write", async () => {
    const app = createApp({ auth: fakeAuth(true) });
    const huge = { version: 1, project: { summary: "x".repeat(1024 * 1024) } };
    for (const route of ADMIN_ROUTES.filter((r) => r.method !== "GET")) {
      const res = await request(app, { ...route, body: huge });
      expect(res.status, `${route.method} ${route.path}`).toBe(413);
      expect((await res.json()).error.code).toBe("payload_too_large");
    }
  });

  it("[PRJ-020] a body with an explicit Content-Length over 1 MB answers 413", async () => {
    const app = createApp({ auth: fakeAuth(true) });
    const bytes = new TextEncoder().encode(
      JSON.stringify({ version: 1, project: { summary: "x".repeat(1024 * 1024 + 10) } }),
    );
    const res = await app.request(`${BASE}/api/admin/projects/${ID}/publish`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Content-Length": String(bytes.byteLength),
        Origin: BASE,
      },
      body: bytes,
    });
    expect(res.status).toBe(413);
    expect((await res.json()).error.code).toBe("payload_too_large");
  });

  it("[PRJ-020] a body without Content-Length over 1 MB still answers 413", async () => {
    const app = createApp({ auth: fakeAuth(true) });
    const chunk = new TextEncoder().encode("x".repeat(256 * 1024));
    let sent = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (sent >= 5) return controller.close();
        sent += 1;
        controller.enqueue(chunk);
      },
    });
    const res = await app.request(`${BASE}/api/admin/projects/${ID}/draft`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Origin: BASE },
      body,
      // @ts-expect-error -- Node's fetch needs `duplex` for a streamed body
      duplex: "half",
    });
    expect(res.status).toBe(413);
  });

  it("[PRJ-023] a bulk body with no items, over 100 items or an unknown action answers 400", async () => {
    const app = createApp({ auth: fakeAuth(true) });
    const items = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
        version: 1,
      }));
    for (const body of [
      { action: "publish", items: [] },
      { action: "publish", items: items(101) },
      { action: "archive", items: items(1) },
    ]) {
      const res = await request(app, { method: "POST", path: "/api/admin/projects/bulk", body });
      expect(res.status, JSON.stringify(body).slice(0, 40)).toBe(400);
      expect((await res.json()).error.code).toBe("validation_failed");
    }
  });

  it("[PRJ-024] the route table lists every admin projects route as owner-only", () => {
    const routes = listAdminRoutes(createApp({ auth: neverCalled }));
    const projects = routes.filter((r) => r.path.startsWith("/api/admin/projects"));
    const expected = [
      "GET /api/admin/projects",
      "POST /api/admin/projects",
      "PUT /api/admin/projects/order",
      "POST /api/admin/projects/bulk",
      "POST /api/admin/projects/media/process",
      "GET /api/admin/projects/:id",
      "DELETE /api/admin/projects/:id",
      "PUT /api/admin/projects/:id/draft",
      "POST /api/admin/projects/:id/publish",
      "POST /api/admin/projects/:id/discard",
      "POST /api/admin/projects/:id/unpublish",
      "POST /api/admin/projects/:id/duplicate",
    ];
    for (const entry of expected) {
      const [method, path] = entry.split(" ");
      expect(projects, entry).toContainEqual({ method, path, guarded: true });
    }
    expect(projects).toHaveLength(expected.length);
  });

  it("[PRJ-021] GET /api/projects returns the published public fields with the public cache header", async () => {
    const app = createApp({ projects: { getPublished: async () => [publicProject()] } });
    const res = await app.request(`${BASE}/api/projects`);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe(PUBLIC_PROJECTS_CACHE_CONTROL);
    expect(PUBLIC_PROJECTS_CACHE_CONTROL).toBe("public, s-maxage=60, stale-while-revalidate=300");
    const { items } = (await res.json()) as { items: Record<string, unknown>[] };
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      slug: "skyvoya",
      name: "Skyvoya",
      cover: { url: `${MEDIA}/cover-w1600.webp` },
      detailUrl: "/projects/skyvoya",
    });
  });

  it("[PRJ-021] the public payload carries no database id, no updatedAt and no upload key", async () => {
    const project = publicProject({ details: detailsWithImage, detailsText: "Case study" });
    const app = createApp({
      projects: {
        getPublished: async () => [project],
        getPublishedBySlug: async () => project,
      },
    });
    for (const path of ["/api/projects", "/api/projects/skyvoya"]) {
      const raw = await (await app.request(`${BASE}${path}`)).text();
      expect(raw, path).not.toContain(ID);
      expect(raw, path).not.toContain("updatedAt");
      expect(raw, path).not.toContain("mediaBaseUrl");
      // The rich text image appears only as its public URL, never as the bare key.
      expect(raw.split(DETAIL_KEY).length - 1, path).toBe(1);
      expect(raw, path).toContain(`${MEDIA}/${DETAIL_KEY}`);
    }
  });

  it("[PRJ-021] a rich text image without a public media URL is left out rather than exposing its key", async () => {
    const project = publicProject({ details: detailsWithImage, mediaBaseUrl: null });
    const app = createApp({ projects: { getPublishedBySlug: async () => project } });
    const raw = await (await app.request(`${BASE}/api/projects/skyvoya`)).text();
    expect(raw).not.toContain(DETAIL_KEY);
    expect(raw).toContain("Case study");
  });

  it("[PRJ-021] GET /api/projects/:slug returns one published project with the public cache header", async () => {
    const app = createApp({
      projects: {
        getPublishedBySlug: async (slug) => (slug === "skyvoya" ? publicProject() : null),
      },
    });
    const res = await app.request(`${BASE}/api/projects/skyvoya`);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe(PUBLIC_PROJECTS_CACHE_CONTROL);
    expect((await res.json()).slug).toBe("skyvoya");
  });

  it("[PRJ-021] an unknown or unpublished slug answers 404 that is not cached", async () => {
    const app = createApp({ projects: { getPublishedBySlug: async () => null } });
    const res = await app.request(`${BASE}/api/projects/draft-only`);
    expect(res.status).toBe(404);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect((await res.json()).error.code).toBe("not_found");
  });

  it("[PRJ-021] a malformed or reserved slug answers 404 without reading", async () => {
    const read = vi.fn(async () => null);
    const app = createApp({ projects: { getPublishedBySlug: read } });
    for (const slug of ["Not_A_Slug", "opengraph-image-1x2y3z"]) {
      const res = await app.request(`${BASE}/api/projects/${slug}`);
      expect(res.status, slug).toBe(404);
      expect(res.headers.get("cache-control"), slug).toBe("no-store");
    }
    expect(read).not.toHaveBeenCalled();
  });

  it("[PRJ-022] GET /api/projects leaves out hidden projects and lists a case-study-off project without details, gallery or detail URL", async () => {
    const details: RichTextDoc = {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "NDA" }] }],
    };
    const shown = publicProject({ slug: "shown" });
    const hidden = publicProject({ slug: "hidden", showOnHomepage: false });
    const off = publicProject({
      slug: "no-case-study",
      showCaseStudy: false,
      details,
      detailsText: "NDA",
      gallery: [photo],
      metaTitle: "NDA meta title",
      metaDescription: "NDA meta description",
      ogImageUrl: `${MEDIA}/nda-og.webp`,
    });
    const app = createApp({ projects: { getPublished: async () => [shown, hidden, off] } });
    const { items } = (await (await app.request(`${BASE}/api/projects`)).json()) as {
      items: { slug: string }[];
    };
    expect(items.map((p) => p.slug)).toEqual(["shown", "no-case-study"]);
    expect(items[1]).toMatchObject({
      details: EMPTY_RICH_TEXT,
      detailsText: "",
      gallery: [],
      detailUrl: null,
      // No detail page, so none of its SEO fields either (Task 3 review M5).
      metaTitle: "",
      metaDescription: "",
      ogImageUrl: null,
    });
    expect(JSON.stringify(items)).not.toContain("NDA");
  });

  it("[PRJ-022] GET /api/projects lists exactly what /projects renders for the same data", async () => {
    const fixture = [
      publicProject({ slug: "a", featured: true }),
      publicProject({ slug: "b", showOnHomepage: false }),
      publicProject({ slug: "c", showCaseStudy: false }),
      publicProject({ slug: "d", category: "Plugins" }),
      publicProject({ slug: "e", showOnHomepage: false, showCaseStudy: false }),
    ];
    const app = createApp({ projects: { getPublished: async () => fixture } });
    const { items } = (await (await app.request(`${BASE}/api/projects`)).json()) as {
      items: { slug: string; detailUrl: string | null }[];
    };
    const page = projectsListView(fixture).projects;
    expect(items.map((p) => p.slug)).toEqual(page.map((p) => p.slug));
    // A detail URL exactly where the page links a card to its case study (PRJ-062).
    expect(items.map((p) => p.detailUrl)).toEqual(
      page.map((p) => (p.showCaseStudy ? `/projects/${p.slug}` : null)),
    );
  });

  it("[PRJ-022] GET /api/projects/:slug answers 404 (not cached) for a project whose case study is off", async () => {
    const projects: Record<string, PublicProject> = {
      "no-case-study": publicProject({ slug: "no-case-study", showCaseStudy: false }),
      "off-home": publicProject({ slug: "off-home", showOnHomepage: false }),
    };
    const app = createApp({
      projects: { getPublishedBySlug: async (slug) => projects[slug] ?? null },
    });
    const off = await app.request(`${BASE}/api/projects/no-case-study`);
    expect(off.status).toBe(404);
    expect(off.headers.get("cache-control")).toBe("no-store");
    // Hidden from the homepage and /projects only: its case study page is public (PRJ-069), so is its API entry.
    expect((await app.request(`${BASE}/api/projects/off-home`)).status).toBe(200);
  });

  it("[PRJ-022] an old slug whose project has its case study off answers 404, not a redirect", async () => {
    const app = createApp({
      projects: {
        getPublishedBySlug: async (slug) =>
          slug === "old"
            ? { redirectTo: "current" }
            : publicProject({ slug: "current", showCaseStudy: false }),
      },
    });
    const res = await app.request(`${BASE}/api/projects/old`);
    expect(res.status).toBe(404);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("[PRJ-021] an old slug of a published project answers 308 to the current API URL, never cached", async () => {
    const app = createApp({
      projects: {
        getPublishedBySlug: async (slug) =>
          slug === "skyvoya" ? { redirectTo: "skyvoya-travel" } : publicProject({ slug }),
      },
    });
    const res = await app.request(`${BASE}/api/projects/skyvoya`);
    expect(res.status).toBe(308);
    expect(res.headers.get("location")).toBe("/api/projects/skyvoya-travel");
    expect(res.headers.get("cache-control")).toBe("no-store");
  });
});
