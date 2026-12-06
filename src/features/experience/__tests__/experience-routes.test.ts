import { describe, expect, it, vi } from "vitest";
import type { Auth } from "@/features/auth";
import { listAdminRoutes, ownerAuthDouble } from "@/features/auth/testing";
import { EMPTY_RICH_TEXT } from "@/shared/lib/rich-text/normalize";
import type { PublicExperience } from "../schemas/experience";

vi.mock("next/cache", () => ({ cacheTag: () => {}, cacheLife: () => {}, revalidateTag: () => {} }));

const { createApp } = await import("@/server/app");
const { PUBLIC_EXPERIENCE_CACHE_CONTROL } = await import("../api/experience-routes");

const BASE = "http://localhost:3000";
const ID = "00000000-0000-4000-8000-000000000001";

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

/** Every admin experience route with a representative body. */
const ADMIN_ROUTES: { method: string; path: string; body?: unknown }[] = [
  { method: "GET", path: "/api/admin/experience" },
  { method: "POST", path: "/api/admin/experience", body: {} },
  { method: "PUT", path: "/api/admin/experience/order", body: { ids: [], version: 0 } },
  {
    method: "POST",
    path: "/api/admin/experience/media/process",
    body: { kind: "photo", key: "x" },
  },
  { method: "GET", path: `/api/admin/experience/${ID}` },
  { method: "DELETE", path: `/api/admin/experience/${ID}`, body: { version: 1 } },
  { method: "PUT", path: `/api/admin/experience/${ID}/draft`, body: { version: 1 } },
  { method: "POST", path: `/api/admin/experience/${ID}/publish`, body: { version: 1 } },
  { method: "POST", path: `/api/admin/experience/${ID}/discard`, body: { version: 1 } },
  { method: "POST", path: `/api/admin/experience/${ID}/unpublish`, body: { version: 1 } },
  { method: "POST", path: `/api/admin/experience/${ID}/duplicate` },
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

function publicRole(overrides: Partial<PublicExperience> = {}): PublicExperience {
  return {
    id: ID,
    slug: "acme",
    role: "Software Engineer",
    company: "Acme",
    location: "Lisbon",
    employmentType: "full-time",
    startMonth: "2024-03",
    endMonth: null,
    isCurrent: true,
    logo: null,
    summary: "Built the booking flow.",
    details: structuredClone(EMPTY_RICH_TEXT),
    detailsText: "",
    skills: [],
    gallery: [],
    metaTitle: "",
    metaDescription: "",
    ogImageUrl: null,
    showOnHomepage: true,
    showDetailsLink: true,
    mediaBaseUrl: null,
    publishedAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("experience API (no database)", () => {
  it("[EXP-020] every admin experience route answers 401 without an owner session", async () => {
    const app = createApp({ auth: fakeAuth(false) });
    for (const route of ADMIN_ROUTES) {
      const res = await request(app, route);
      expect(res.status, `${route.method} ${route.path}`).toBe(401);
      expect((await res.json()).error.code).toBe("unauthorized");
    }
  });

  it("[EXP-020] admin experience writes from an untrusted origin answer 403", async () => {
    const app = createApp({ auth: fakeAuth(true) });
    for (const route of ADMIN_ROUTES.filter((r) => r.method !== "GET")) {
      const res = await request(app, route, { Origin: "https://evil.example" });
      expect(res.status, `${route.method} ${route.path}`).toBe(403);
    }
  });

  it("[EXP-020] an id that is not a uuid answers 404 not_found", async () => {
    const app = createApp({ auth: fakeAuth(true) });
    const res = await request(app, { method: "GET", path: "/api/admin/experience/not-a-uuid" });
    expect(res.status).toBe(404);
    expect((await res.json()).error.code).toBe("not_found");
  });

  it("[EXP-006] a rich-text body over 1 MB answers 413 payload_too_large before validation", async () => {
    const app = createApp({ auth: fakeAuth(true) });
    const huge = { version: 1, experience: { summary: "x".repeat(1024 * 1024) } };
    for (const path of [
      "/api/admin/experience",
      `/api/admin/experience/${ID}/draft`,
      `/api/admin/experience/${ID}/publish`,
    ]) {
      const method = path.endsWith("/draft") ? "PUT" : "POST";
      const res = await request(app, { method, path, body: huge });
      expect(res.status, path).toBe(413);
      expect((await res.json()).error.code).toBe("payload_too_large");
    }
  });

  it("[EXP-006] a body with an explicit Content-Length over 1 MB answers 413", async () => {
    const app = createApp({ auth: fakeAuth(true) });
    const bytes = new TextEncoder().encode(
      JSON.stringify({ version: 1, experience: { summary: "x".repeat(1024 * 1024 + 10) } }),
    );
    const res = await app.request(`${BASE}/api/admin/experience/${ID}/publish`, {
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

  it("[EXP-006] a body without Content-Length over 1 MB still answers 413", async () => {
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
    const res = await app.request(`${BASE}/api/admin/experience/${ID}/draft`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Origin: BASE },
      body,
      // @ts-expect-error -- Node's fetch needs `duplex` for a streamed body
      duplex: "half",
    });
    expect(res.status).toBe(413);
  });

  it("[EXP-022] the route table lists every admin experience route as owner-only", () => {
    const routes = listAdminRoutes(createApp({ auth: neverCalled }));
    const experience = routes.filter((r) => r.path.startsWith("/api/admin/experience"));
    const expected = [
      "GET /api/admin/experience",
      "POST /api/admin/experience",
      "PUT /api/admin/experience/order",
      "POST /api/admin/experience/media/process",
      "GET /api/admin/experience/:id",
      "DELETE /api/admin/experience/:id",
      "PUT /api/admin/experience/:id/draft",
      "POST /api/admin/experience/:id/publish",
      "POST /api/admin/experience/:id/discard",
      "POST /api/admin/experience/:id/unpublish",
      "POST /api/admin/experience/:id/duplicate",
    ];
    for (const entry of expected) {
      const [method, path] = entry.split(" ");
      expect(experience, entry).toContainEqual({ method, path, guarded: true });
    }
    expect(experience.every((r) => r.guarded)).toBe(true);
  });

  it("[EXP-021] GET /api/experience returns published roles with the public cache header", async () => {
    const roles = [publicRole()];
    const app = createApp({ experience: { getPublished: async () => roles } });
    const res = await app.request(`${BASE}/api/experience`);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe(PUBLIC_EXPERIENCE_CACHE_CONTROL);
    expect(PUBLIC_EXPERIENCE_CACHE_CONTROL).toBe("public, s-maxage=60, stale-while-revalidate=300");
    expect(await res.json()).toEqual({ items: roles });
  });

  it("[EXP-021] GET /api/experience/:slug returns one published role with the public cache header", async () => {
    const app = createApp({
      experience: { getPublishedBySlug: async (slug) => (slug === "acme" ? publicRole() : null) },
    });
    const res = await app.request(`${BASE}/api/experience/acme`);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe(PUBLIC_EXPERIENCE_CACHE_CONTROL);
    expect((await res.json()).slug).toBe("acme");
  });

  it("[EXP-021] an unknown or unpublished slug answers 404 that is not cached", async () => {
    const app = createApp({ experience: { getPublishedBySlug: async () => null } });
    const res = await app.request(`${BASE}/api/experience/draft-only`);
    expect(res.status).toBe(404);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect((await res.json()).error.code).toBe("not_found");
  });

  it("[EXP-088] GET /api/experience leaves out roles hidden from the homepage and the details of details-off roles", async () => {
    const details = {
      type: "doc" as const,
      content: [{ type: "paragraph" as const, content: [{ type: "text" as const, text: "NDA" }] }],
    };
    const photo = {
      id: "p1",
      url: "https://media.example/p1.webp",
      variants: [],
      width: 10,
      height: 10,
      caption: "",
    };
    const shown = publicRole({ slug: "shown" });
    const hidden = publicRole({ slug: "hidden", showOnHomepage: false, details, gallery: [photo] });
    const detailsOff = publicRole({
      slug: "no-details",
      showDetailsLink: false,
      details,
      detailsText: "NDA",
      gallery: [photo],
    });
    const app = createApp({
      experience: { getPublished: async () => [shown, hidden, detailsOff] },
    });
    const res = await app.request(`${BASE}/api/experience`);
    expect(res.status).toBe(200);
    const { items } = (await res.json()) as { items: PublicExperience[] };
    expect(items.map((r) => r.slug)).toEqual(["shown", "no-details"]);
    expect(items[1]).toMatchObject({ details: EMPTY_RICH_TEXT, detailsText: "", gallery: [] });
    expect(JSON.stringify(items)).not.toContain("NDA");
  });

  it("[EXP-088] GET /api/experience/:slug answers 404 (not cached) for a role whose details page is off", async () => {
    const roles: Record<string, PublicExperience> = {
      "no-details": publicRole({ slug: "no-details", showDetailsLink: false }),
      "off-home": publicRole({ slug: "off-home", showOnHomepage: false }),
    };
    const app = createApp({
      experience: { getPublishedBySlug: async (slug) => roles[slug] ?? null },
    });
    const off = await app.request(`${BASE}/api/experience/no-details`);
    expect(off.status).toBe(404);
    expect(off.headers.get("cache-control")).toBe("no-store");
    // Hidden from the homepage only: its detail page is public (EXP-069), so is its API entry.
    expect((await app.request(`${BASE}/api/experience/off-home`)).status).toBe(200);
  });

  it("[EXP-021] a malformed slug answers 404 without reading", async () => {
    const read = vi.fn(async () => null);
    const app = createApp({ experience: { getPublishedBySlug: read } });
    const res = await app.request(`${BASE}/api/experience/Not_A_Slug`);
    expect(res.status).toBe(404);
    expect(read).not.toHaveBeenCalled();
  });

  it("[EXP-007] an old slug of a published role answers 308 to the current API URL", async () => {
    const app = createApp({
      experience: { getPublishedBySlug: async () => ({ redirectTo: "acme-labs" }) },
    });
    const res = await app.request(`${BASE}/api/experience/acme`);
    expect(res.status).toBe(308);
    expect(res.headers.get("location")).toBe("/api/experience/acme-labs");
    // The slug may be reused by a later publish, so the redirect is never cached.
    expect(res.headers.get("cache-control")).toBe("no-store");
  });
});
