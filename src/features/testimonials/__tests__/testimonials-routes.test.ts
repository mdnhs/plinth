import { describe, expect, it, vi } from "vitest";
import type { Auth } from "@/features/auth";
import { listAdminRoutes, ownerAuthDouble } from "@/features/auth/testing";
import type { PublicTestimonial } from "../schemas/testimonials";

vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: () => {},
  revalidatePath: () => {},
}));

const { createApp } = await import("@/server/app");
const { PUBLIC_TESTIMONIALS_CACHE_CONTROL, TESTIMONIALS_MAX_BODY_BYTES } =
  await import("../api/testimonials-routes");

const BASE = "http://localhost:3000";
const ID = "00000000-0000-4000-8000-000000000001";
const MEDIA = "https://media.example";
const PHOTO = "uploads/2026/00000000-0000-4000-8000-0000000000e1";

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

const testimonial = {
  quote: "Reliable, clear in code review, and quick to pick up new tools.",
  authorName: "Pablo Ortiz",
  authorRole: "Product Owner",
  company: "Basketly",
  initials: "",
  avatarKey: null,
  visible: true,
};

/** Every admin testimonials route with a representative body. */
const ADMIN_ROUTES: { method: string; path: string; body?: unknown }[] = [
  { method: "GET", path: "/api/admin/testimonials" },
  { method: "POST", path: "/api/admin/testimonials", body: testimonial },
  { method: "PUT", path: "/api/admin/testimonials/order", body: { ids: [], version: 0 } },
  {
    method: "POST",
    path: "/api/admin/testimonials/media/process",
    body: { kind: "avatar", key: "x" },
  },
  { method: "GET", path: `/api/admin/testimonials/${ID}` },
  { method: "PUT", path: `/api/admin/testimonials/${ID}`, body: { testimonial, version: 1 } },
  { method: "DELETE", path: `/api/admin/testimonials/${ID}`, body: { version: 1 } },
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

type Issues = { error: { code: string; issues: { path: string[] }[] } };
const paths = (body: Issues) => body.error.issues.map((i) => i.path.join("."));

function publicTestimonial(overrides: Partial<PublicTestimonial> = {}): PublicTestimonial {
  return {
    quote: "Reliable, clear in code review, and quick to pick up new tools.",
    name: "Pablo Ortiz",
    role: "Product Owner",
    company: "Basketly",
    roleLine: "Product Owner · Basketly",
    initials: "PO",
    avatar: { url: `${MEDIA}/${PHOTO}-w128.webp`, url2x: `${MEDIA}/${PHOTO}-w256.webp` },
    ...overrides,
  };
}

const PAYLOAD_KEYS = ["avatar", "company", "initials", "name", "quote", "role", "roleLine"];

describe("testimonials API (no database)", () => {
  it("[TST-020] every admin testimonials route answers 401 without an owner session", async () => {
    const app = createApp({ auth: fakeAuth(false) });
    for (const route of ADMIN_ROUTES) {
      const res = await request(app, route);
      expect(res.status, `${route.method} ${route.path}`).toBe(401);
      expect((await res.json()).error.code).toBe("unauthorized");
    }
  });

  it("[TST-020] without an owner session a non-uuid id answers 401, not 404 (auth runs before the id check)", async () => {
    const db = vi.fn(() => {
      throw new Error("an unauthenticated request must not reach the database");
    });
    const app = createApp({ auth: fakeAuth(false), testimonials: { db } });
    for (const [method, body] of [
      ["GET", undefined],
      ["PUT", { testimonial, version: 1 }],
      ["DELETE", { version: 1 }],
    ] as const) {
      const res = await request(app, { method, path: "/api/admin/testimonials/not-a-uuid", body });
      expect(res.status, method).toBe(401);
      expect((await res.json()).error.code, method).toBe("unauthorized");
    }
    expect(db).not.toHaveBeenCalled();
  });

  it("[TST-020] admin testimonials writes from an untrusted origin answer 403", async () => {
    const app = createApp({ auth: fakeAuth(true) });
    for (const route of ADMIN_ROUTES.filter((r) => r.method !== "GET")) {
      const res = await request(app, route, { Origin: "https://evil.example" });
      expect(res.status, `${route.method} ${route.path}`).toBe(403);
      expect((await res.json()).error.code).toBe("forbidden");
    }
  });

  it("[TST-020] an id that is not a uuid answers 404 not_found on every id route without reading", async () => {
    const db = vi.fn(() => {
      throw new Error("a malformed id must not reach the database");
    });
    const app = createApp({ auth: fakeAuth(true), testimonials: { db } });
    for (const [method, body] of [
      ["GET", undefined],
      ["PUT", { testimonial, version: 1 }],
      ["DELETE", { version: 1 }],
    ] as const) {
      const res = await request(app, { method, path: "/api/admin/testimonials/not-a-uuid", body });
      expect(res.status, method).toBe(404);
      expect((await res.json()).error.code, method).toBe("not_found");
    }
    expect(db).not.toHaveBeenCalled();
  });

  it("[TST-020] the body cap is 64 KB and a larger body answers 413 payload_too_large on every write", async () => {
    expect(TESTIMONIALS_MAX_BODY_BYTES).toBe(64 * 1024);
    const app = createApp({ auth: fakeAuth(true) });
    const huge = { version: 1, testimonial: { ...testimonial, quote: "x".repeat(64 * 1024) } };
    for (const route of ADMIN_ROUTES.filter((r) => r.method !== "GET")) {
      const res = await request(app, { ...route, body: huge });
      expect(res.status, `${route.method} ${route.path}`).toBe(413);
      expect((await res.json()).error.code).toBe("payload_too_large");
    }
  });

  it("[TST-020] a streamed body without Content-Length over 64 KB still answers 413", async () => {
    const app = createApp({ auth: fakeAuth(true) });
    const chunk = new TextEncoder().encode("x".repeat(16 * 1024));
    let sent = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (sent >= 6) return controller.close();
        sent += 1;
        controller.enqueue(chunk);
      },
    });
    const res = await app.request(`${BASE}/api/admin/testimonials/${ID}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Origin: BASE },
      body,
      // @ts-expect-error -- Node's fetch needs `duplex` for a streamed body
      duplex: "half",
    });
    expect(res.status).toBe(413);
    expect((await res.json()).error.code).toBe("payload_too_large");
  });

  it("[TST-020] an invalid create body answers 400 validation_failed with field paths, never reaching the database", async () => {
    const db = vi.fn(() => {
      throw new Error("an invalid body must not reach the database");
    });
    const app = createApp({ auth: fakeAuth(true), testimonials: { db } });
    const res = await request(app, {
      method: "POST",
      path: "/api/admin/testimonials",
      body: {
        ...testimonial,
        quote: "   ",
        authorName: "x".repeat(81),
        initials: "ABCD",
        avatarKey: "uploads/2026/not-processed.png",
        extra: true,
      },
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as Issues;
    expect(body.error.code).toBe("validation_failed");
    expect(paths(body)).toEqual(
      expect.arrayContaining(["quote", "authorName", "initials", "avatarKey", ""]),
    );
    expect(db).not.toHaveBeenCalled();
  });

  it("[TST-020] an invalid save or delete body answers 400 with paths under testimonial and version", async () => {
    const app = createApp({ auth: fakeAuth(true) });
    const save = await request(app, {
      method: "PUT",
      path: `/api/admin/testimonials/${ID}`,
      body: { version: -1, testimonial: { ...testimonial, company: "x".repeat(81) } },
    });
    expect(save.status).toBe(400);
    expect(paths((await save.json()) as Issues)).toEqual(
      expect.arrayContaining(["version", "testimonial.company"]),
    );
    const del = await request(app, {
      method: "DELETE",
      path: `/api/admin/testimonials/${ID}`,
      body: { version: 2 ** 31 },
    });
    expect(del.status).toBe(400);
    expect(paths((await del.json()) as Issues)).toEqual(["version"]);
  });

  it("[TST-020] a reorder with a non-uuid id answers 400 at ids.<n> and more than 500 ids at ids, never reaching the database", async () => {
    const db = vi.fn(() => {
      throw new Error("an invalid order must not reach the database");
    });
    const app = createApp({ auth: fakeAuth(true), testimonials: { db } });
    const bad = await request(app, {
      method: "PUT",
      path: "/api/admin/testimonials/order",
      body: { ids: [ID, "not-a-uuid"], version: 0 },
    });
    expect(bad.status).toBe(400);
    const badBody = (await bad.json()) as Issues;
    expect(badBody.error.code).toBe("validation_failed");
    expect(paths(badBody)).toEqual(["ids.1"]);
    const tooMany = await request(app, {
      method: "PUT",
      path: "/api/admin/testimonials/order",
      body: { ids: Array.from({ length: 501 }, () => ID), version: 0 },
    });
    expect(tooMany.status).toBe(400);
    expect(paths((await tooMany.json()) as Issues)).toEqual(["ids"]);
    expect(db).not.toHaveBeenCalled();
  });

  it("[TST-010] media processing refuses an SVG key or another kind with 400 before any storage work", async () => {
    const getStorage = vi.fn(async () => {
      throw new Error("storage must not be resolved for an invalid body");
    });
    const rateLimit = vi.fn(async () => ({ ok: true as const }));
    const app = createApp({ auth: fakeAuth(true), testimonials: { getStorage, rateLimit } });
    for (const body of [
      { kind: "avatar", key: "uploads/2026/00000000-0000-4000-8000-000000000101.svg" },
      { kind: "logo", key: "uploads/2026/00000000-0000-4000-8000-000000000101.png" },
    ]) {
      const res = await request(app, {
        method: "POST",
        path: "/api/admin/testimonials/media/process",
        body,
      });
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect((await res.json()).error.code).toBe("validation_failed");
    }
    expect(getStorage).not.toHaveBeenCalled();
    expect(rateLimit).not.toHaveBeenCalled();
  });

  it("[TST-023] the route table lists every admin testimonials route as owner-only", () => {
    const routes = listAdminRoutes(createApp({ auth: neverCalled }));
    const mine = routes.filter((r) => r.path.startsWith("/api/admin/testimonials"));
    const expected = [
      "GET /api/admin/testimonials",
      "POST /api/admin/testimonials",
      "PUT /api/admin/testimonials/order",
      "POST /api/admin/testimonials/media/process",
      "GET /api/admin/testimonials/:id",
      "PUT /api/admin/testimonials/:id",
      "DELETE /api/admin/testimonials/:id",
    ];
    for (const line of expected) {
      const [method, path] = line.split(" ");
      expect(mine, line).toContainEqual({ method, path, guarded: true });
    }
    expect(mine).toHaveLength(expected.length);
  });

  it("[TST-021] GET /api/testimonials returns the allow-listed payload in order with the public cache header", async () => {
    const app = createApp({
      testimonials: {
        getVisible: async () => [
          publicTestimonial(),
          publicTestimonial({
            quote: "Second",
            name: "Hana Sato",
            role: "",
            company: "Halcyon",
            roleLine: "Halcyon",
            initials: "HS",
            avatar: null,
          }),
        ],
      },
    });
    const res = await app.request(`${BASE}/api/testimonials`);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe(PUBLIC_TESTIMONIALS_CACHE_CONTROL);
    expect(PUBLIC_TESTIMONIALS_CACHE_CONTROL).toBe(
      "public, s-maxage=60, stale-while-revalidate=300",
    );
    expect(await res.json()).toEqual({
      items: [
        {
          quote: "Reliable, clear in code review, and quick to pick up new tools.",
          name: "Pablo Ortiz",
          role: "Product Owner",
          company: "Basketly",
          roleLine: "Product Owner · Basketly",
          initials: "PO",
          avatar: { url: `${MEDIA}/${PHOTO}-w128.webp`, url2x: `${MEDIA}/${PHOTO}-w256.webp` },
        },
        {
          quote: "Second",
          name: "Hana Sato",
          role: "",
          company: "Halcyon",
          roleLine: "Halcyon",
          initials: "HS",
          avatar: null,
        },
      ],
    });
  });

  it("[TST-021] each public testimonial has exactly the allow-listed keys even when the read carries more", async () => {
    const leaky = {
      ...publicTestimonial(),
      id: ID,
      version: 3,
      position: 0,
      visible: true,
      updatedAt: "2026-12-01T00:00:00.000Z",
      avatarKey: `${PHOTO}-w256.webp`,
      avatarVariants: [{ key: `${PHOTO}-w128.webp`, width: 128, height: 128 }],
      avatar: {
        url: `${MEDIA}/${PHOTO}-w128.webp`,
        url2x: `${MEDIA}/${PHOTO}-w256.webp`,
        key: `${PHOTO}-w256.webp`,
      },
    } as PublicTestimonial;
    const app = createApp({ testimonials: { getVisible: async () => [leaky] } });
    const raw = await (await app.request(`${BASE}/api/testimonials`)).text();
    const { items } = JSON.parse(raw) as { items: Record<string, unknown>[] };
    expect(Object.keys(items[0]!).sort()).toEqual(PAYLOAD_KEYS);
    expect(Object.keys(items[0]!.avatar as object).sort()).toEqual(["url", "url2x"]);
    expect(raw).not.toContain(ID);
    expect(raw).not.toContain("updatedAt");
    expect(raw).not.toContain("version");
    expect(raw).not.toContain("position");
    // The photo appears only as its public URLs, never as a bare upload key.
    expect(raw.split(PHOTO).length - 1).toBe(raw.split(`${MEDIA}/${PHOTO}`).length - 1);
  });

  it("[TST-021] an empty read answers an empty list", async () => {
    const app = createApp({ testimonials: { getVisible: async () => [] } });
    const res = await app.request(`${BASE}/api/testimonials`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ items: [] });
  });
});
