import { describe, expect, it, vi } from "vitest";
import type { Auth } from "@/features/auth";
import { listAdminRoutes, ownerAuthDouble } from "@/features/auth/testing";
import type { PublicTechStack } from "../schemas/tech-stack";

vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: () => {},
  revalidatePath: () => {},
}));

const { createApp } = await import("@/server/app");
const { PUBLIC_TECH_STACK_CACHE_CONTROL, TECH_STACK_MAX_BODY_BYTES } =
  await import("../api/tech-stack-routes");

const BASE = "http://localhost:3000";
const ID = "00000000-0000-4000-8000-000000000001";
const MEDIA = "https://media.example";
const LOGO = "uploads/2026/00000000-0000-4000-8000-0000000000e1";
const DISPLAY = {
  autoScroll: false,
  showNames: true,
  grayscaleUntilHover: false,
  scrollSpeed: "slow",
};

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

const technology = { name: "Next.js", groupId: ID, monogram: "", logoKey: null, visible: true };

/** Every admin tech stack route with a representative body. */
const ADMIN_ROUTES: { method: string; path: string; body?: unknown }[] = [
  { method: "GET", path: "/api/admin/tech-stack" },
  { method: "POST", path: "/api/admin/tech-stack/groups", body: { name: "Frontend" } },
  { method: "PUT", path: "/api/admin/tech-stack/groups/order", body: { ids: [], version: 0 } },
  {
    method: "PUT",
    path: `/api/admin/tech-stack/groups/${ID}`,
    body: { group: { name: "Frontend" }, version: 1 },
  },
  { method: "DELETE", path: `/api/admin/tech-stack/groups/${ID}`, body: { version: 1 } },
  {
    method: "PUT",
    path: `/api/admin/tech-stack/groups/${ID}/order`,
    body: { ids: [], version: 1 },
  },
  { method: "POST", path: "/api/admin/tech-stack/technologies", body: technology },
  { method: "GET", path: `/api/admin/tech-stack/technologies/${ID}` },
  {
    method: "PUT",
    path: `/api/admin/tech-stack/technologies/${ID}`,
    body: { technology, version: 1 },
  },
  { method: "DELETE", path: `/api/admin/tech-stack/technologies/${ID}`, body: { version: 1 } },
  {
    method: "PUT",
    path: "/api/admin/tech-stack/settings",
    body: { settings: DISPLAY, version: 0 },
  },
  { method: "POST", path: "/api/admin/tech-stack/media/process", body: { kind: "logo", key: "x" } },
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

type ErrorBody = { error: { code: string; issues?: { path: string[] }[] } };
const issuePaths = async (res: Response) =>
  ((await res.json()) as ErrorBody).error.issues?.map((i) => i.path.join("."));

const stack = (): PublicTechStack => ({
  groups: [
    {
      name: "Frontend",
      items: [
        { name: "Next.js", monogram: "N", logo: null },
        {
          name: "React",
          monogram: "R",
          logo: { url: `${MEDIA}/${LOGO}-w128.webp`, url2x: `${MEDIA}/${LOGO}-w256.webp` },
        },
      ],
    },
  ],
  display: { autoScroll: true, showNames: false, grayscaleUntilHover: true, scrollSpeed: "fast" },
});

describe("tech stack API (no database)", () => {
  it("[TEC-020] every admin tech stack route answers 401 without an owner session", async () => {
    const app = createApp({ auth: fakeAuth(false) });
    for (const route of ADMIN_ROUTES) {
      const res = await request(app, route);
      expect(res.status, `${route.method} ${route.path}`).toBe(401);
      expect(((await res.json()) as ErrorBody).error.code).toBe("unauthorized");
    }
  });

  it("[TEC-020] admin tech stack writes from an untrusted origin answer 403", async () => {
    const app = createApp({ auth: fakeAuth(true) });
    for (const route of ADMIN_ROUTES.filter((r) => r.method !== "GET")) {
      const res = await request(app, route, { Origin: "https://evil.example" });
      expect(res.status, `${route.method} ${route.path}`).toBe(403);
      expect(((await res.json()) as ErrorBody).error.code).toBe("forbidden");
    }
  });

  it("[TEC-020] an id that is not a uuid answers 404 not_found on every id route without reading", async () => {
    const db = vi.fn(() => {
      throw new Error("a malformed id must not reach the database");
    });
    const app = createApp({ auth: fakeAuth(true), techStack: { db } });
    for (const route of ADMIN_ROUTES.filter((r) => r.path.includes(ID))) {
      const bad = { ...route, path: route.path.replace(ID, "not-a-uuid") };
      const res = await request(app, bad);
      expect(res.status, `${bad.method} ${bad.path}`).toBe(404);
      expect(((await res.json()) as ErrorBody).error.code).toBe("not_found");
    }
    expect(db).not.toHaveBeenCalled();
  });

  it("[TEC-020] the body cap is 64 KB and a larger body answers 413 payload_too_large on every write", async () => {
    expect(TECH_STACK_MAX_BODY_BYTES).toBe(64 * 1024);
    const app = createApp({ auth: fakeAuth(true) });
    const huge = { version: 1, padding: "x".repeat(64 * 1024) };
    for (const route of ADMIN_ROUTES.filter((r) => r.method !== "GET")) {
      const res = await request(app, { ...route, body: huge });
      expect(res.status, `${route.method} ${route.path}`).toBe(413);
      expect(((await res.json()) as ErrorBody).error.code).toBe("payload_too_large");
    }
  });

  it("[TEC-020] a streamed body without Content-Length over 64 KB still answers 413", async () => {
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
    const res = await app.request(`${BASE}/api/admin/tech-stack/technologies/${ID}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Origin: BASE },
      body,
      // @ts-expect-error -- Node's fetch needs `duplex` for a streamed body
      duplex: "half",
    });
    expect(res.status).toBe(413);
  });

  it("[TEC-020] invalid bodies answer 400 validation_failed with field paths", async () => {
    const db = vi.fn(() => {
      throw new Error("an invalid body must not reach the database");
    });
    const app = createApp({ auth: fakeAuth(true), techStack: { db } });
    const post = (path: string, body: unknown, method = "POST") =>
      request(app, { method, path: `/api/admin/tech-stack${path}`, body });

    const tech = await post("/technologies", {
      ...technology,
      name: " ",
      monogram: "ABCD",
      groupId: "x",
    });
    expect(tech.status).toBe(400);
    expect((await issuePaths(tech))?.sort()).toEqual(["groupId", "monogram", "name"]);

    const save = await post(
      `/technologies/${ID}`,
      { technology: { ...technology, visible: "yes" }, version: 0 },
      "PUT",
    );
    expect((await issuePaths(save))?.sort()).toEqual(["technology.visible", "version"]);

    const group = await post("/groups", { name: "x".repeat(41) });
    expect(await issuePaths(group)).toEqual(["name"]);

    const rename = await post(`/groups/${ID}`, { group: { name: "" }, version: 1 }, "PUT");
    expect(await issuePaths(rename)).toEqual(["group.name"]);

    const settings = await post(
      "/settings",
      { settings: { ...DISPLAY, scrollSpeed: "warp" }, version: 0 },
      "PUT",
    );
    expect(await issuePaths(settings)).toEqual(["settings.scrollSpeed"]);

    const huge = await post(`/technologies/${ID}`, { technology, version: 2_147_483_648 }, "PUT");
    expect(huge.status).toBe(400);
    expect(await issuePaths(huge)).toEqual(["version"]);
    expect(db).not.toHaveBeenCalled();
  });

  it("[TEC-020] a reorder with a non-uuid id answers 400 at ids.<n>, never reaching the database", async () => {
    const db = vi.fn(() => {
      throw new Error("an invalid order must not reach the database");
    });
    const app = createApp({ auth: fakeAuth(true), techStack: { db } });
    for (const path of [
      "/api/admin/tech-stack/groups/order",
      `/api/admin/tech-stack/groups/${ID}/order`,
    ]) {
      const res = await request(app, {
        method: "PUT",
        path,
        body: { ids: [ID, "nope"], version: 1 },
      });
      expect(res.status, path).toBe(400);
      expect(await issuePaths(res)).toEqual(["ids.1"]);
      const tooMany = await request(app, {
        method: "PUT",
        path,
        body: { ids: Array.from({ length: 501 }, () => ID), version: 1 },
      });
      expect(tooMany.status, path).toBe(400);
    }
    expect(db).not.toHaveBeenCalled();
  });

  it("[TEC-012] media processing refuses an SVG or a non-logo kind with 400 before any storage work", async () => {
    const getStorage = vi.fn(async () => {
      throw new Error("storage must not be resolved for an invalid body");
    });
    const app = createApp({ auth: fakeAuth(true), techStack: { getStorage } });
    for (const body of [
      { kind: "logo", key: "uploads/2026/00000000-0000-4000-8000-000000000101.svg" },
      { kind: "photo", key: "uploads/2026/00000000-0000-4000-8000-000000000101.png" },
    ]) {
      const res = await request(app, {
        method: "POST",
        path: "/api/admin/tech-stack/media/process",
        body,
      });
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(((await res.json()) as ErrorBody).error.code).toBe("validation_failed");
    }
    expect(getStorage).not.toHaveBeenCalled();
  });

  it("[TEC-023] the route table lists every admin tech stack route as owner-only", () => {
    const routes = listAdminRoutes(createApp({ auth: neverCalled }));
    const techStack = routes.filter((r) => r.path.startsWith("/api/admin/tech-stack"));
    const expected = [
      "GET /api/admin/tech-stack",
      "POST /api/admin/tech-stack/groups",
      "PUT /api/admin/tech-stack/groups/order",
      "PUT /api/admin/tech-stack/groups/:id",
      "DELETE /api/admin/tech-stack/groups/:id",
      "PUT /api/admin/tech-stack/groups/:id/order",
      "POST /api/admin/tech-stack/technologies",
      "GET /api/admin/tech-stack/technologies/:id",
      "PUT /api/admin/tech-stack/technologies/:id",
      "DELETE /api/admin/tech-stack/technologies/:id",
      "PUT /api/admin/tech-stack/settings",
      "POST /api/admin/tech-stack/media/process",
    ];
    for (const line of expected) {
      const [method, path] = line.split(" ");
      expect(techStack, line).toContainEqual({ method, path, guarded: true });
    }
    expect(techStack).toHaveLength(expected.length);
  });

  it("[TEC-021] GET /api/tech-stack returns the visible stack with the public cache header", async () => {
    const app = createApp({ techStack: { getVisible: async () => stack() } });
    const res = await app.request(`${BASE}/api/tech-stack`);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe(PUBLIC_TECH_STACK_CACHE_CONTROL);
    expect(PUBLIC_TECH_STACK_CACHE_CONTROL).toBe("public, s-maxage=60, stale-while-revalidate=300");
    expect(await res.json()).toEqual(stack());
  });

  it("[TEC-021] the payload has exactly the allow-listed keys even when the read carries more", async () => {
    const leaky = stack() as unknown as {
      groups: Record<string, unknown>[];
      display: Record<string, unknown>;
    } & Record<string, unknown>;
    Object.assign(leaky, { groupsVersion: 4, settingsVersion: 2 });
    Object.assign(leaky.display, { version: 3, updatedAt: "2026-12-01T00:00:00.000Z" });
    Object.assign(leaky.groups[0]!, { id: ID, version: 2, position: 0 });
    const items = leaky.groups[0]!.items as Record<string, unknown>[];
    Object.assign(items[1]!, {
      id: ID,
      version: 3,
      visible: true,
      position: 1,
      updatedAt: "2026-12-01T00:00:00.000Z",
      logoKey: `${LOGO}-w256.webp`,
      logoVariants: [{ key: `${LOGO}-w128.webp`, width: 128, height: 128 }],
    });
    const app = createApp({
      techStack: { getVisible: async () => leaky as unknown as PublicTechStack },
    });
    const raw = await (await app.request(`${BASE}/api/tech-stack`)).text();
    const body = JSON.parse(raw) as {
      groups: { items: Record<string, unknown>[] }[];
      display: Record<string, unknown>;
    } & Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(["display", "groups"]);
    expect(Object.keys(body.groups[0]!).sort()).toEqual(["items", "name"]);
    expect(Object.keys(body.groups[0]!.items[1]!).sort()).toEqual(["logo", "monogram", "name"]);
    expect(Object.keys(body.display).sort()).toEqual([
      "autoScroll",
      "grayscaleUntilHover",
      "scrollSpeed",
      "showNames",
    ]);
    for (const forbidden of [ID, "updatedAt", "version", "logoKey", "position", '"visible"']) {
      expect(raw).not.toContain(forbidden);
    }
    // The logo appears only as its public URLs, never as a bare upload key.
    expect(raw.split(LOGO).length - 1).toBe(raw.split(`${MEDIA}/${LOGO}`).length - 1);
  });

  it("[TEC-021] an empty stack answers no groups and the display settings", async () => {
    const app = createApp({
      techStack: { getVisible: async () => ({ groups: [], display: { ...stack().display } }) },
    });
    expect(await (await app.request(`${BASE}/api/tech-stack`)).json()).toEqual({
      groups: [],
      display: stack().display,
    });
  });
});
