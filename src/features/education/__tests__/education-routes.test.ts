import { afterEach, describe, expect, it, vi } from "vitest";
import type { Auth } from "@/features/auth";
import { listAdminRoutes, ownerAuthDouble } from "@/features/auth/testing";
import type { PublicEducation } from "../schemas/education";

vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: () => {},
  revalidatePath: () => {},
}));

const { createApp } = await import("@/server/app");
const { PUBLIC_EDUCATION_CACHE_CONTROL, EDUCATION_MAX_BODY_BYTES } =
  await import("../api/education-routes");

const BASE = "http://localhost:3000";
const ID = "00000000-0000-4000-8000-000000000001";
const MEDIA = "https://media.example";
const LOGO = "uploads/2026/00000000-0000-4000-8000-0000000000e1";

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

const entry = {
  type: "degree",
  degree: "BSc in Computer Science",
  institution: "Westbrook Institute of Technology",
  location: "Lisbon, Portugal",
  startYear: 2019,
  endYear: 2023,
  result: "CGPA 3.50 / 4.00",
  logoKey: null,
  visible: true,
};

/** Every admin education route with a representative body. */
const ADMIN_ROUTES: { method: string; path: string; body?: unknown }[] = [
  { method: "GET", path: "/api/admin/education" },
  { method: "POST", path: "/api/admin/education", body: entry },
  { method: "PUT", path: "/api/admin/education/order", body: { ids: [], version: 0 } },
  { method: "POST", path: "/api/admin/education/media/process", body: { kind: "logo", key: "x" } },
  { method: "GET", path: `/api/admin/education/${ID}` },
  { method: "PUT", path: `/api/admin/education/${ID}`, body: { education: entry, version: 1 } },
  { method: "DELETE", path: `/api/admin/education/${ID}`, body: { version: 1 } },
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

function publicEntry(overrides: Partial<PublicEducation> = {}): PublicEducation {
  return {
    type: "degree",
    degree: "BSc in Computer Science",
    institution: "Westbrook Institute of Technology",
    location: "Lisbon, Portugal",
    startYear: 2019,
    endYear: 2023,
    result: "CGPA 3.50 / 4.00",
    logo: { url: `${MEDIA}/${LOGO}-w128.webp`, url2x: `${MEDIA}/${LOGO}-w256.webp` },
    ...overrides,
  };
}

const PAYLOAD_KEYS = [
  "degree",
  "institution",
  "location",
  "logo",
  "programLine",
  "result",
  "type",
  "years",
];

afterEach(() => {
  vi.useRealTimers();
});

describe("education API (no database)", () => {
  it("[EDU-020] every admin education route answers 401 without an owner session", async () => {
    const app = createApp({ auth: fakeAuth(false) });
    for (const route of ADMIN_ROUTES) {
      const res = await request(app, route);
      expect(res.status, `${route.method} ${route.path}`).toBe(401);
      expect((await res.json()).error.code).toBe("unauthorized");
    }
  });

  it("[EDU-020] admin education writes from an untrusted origin answer 403", async () => {
    const app = createApp({ auth: fakeAuth(true) });
    for (const route of ADMIN_ROUTES.filter((r) => r.method !== "GET")) {
      const res = await request(app, route, { Origin: "https://evil.example" });
      expect(res.status, `${route.method} ${route.path}`).toBe(403);
      expect((await res.json()).error.code).toBe("forbidden");
    }
  });

  it("[EDU-020] an id that is not a uuid answers 404 not_found on every id route without reading", async () => {
    const db = vi.fn(() => {
      throw new Error("a malformed id must not reach the database");
    });
    const app = createApp({ auth: fakeAuth(true), education: { db } });
    for (const [method, body] of [
      ["GET", undefined],
      ["PUT", { education: entry, version: 1 }],
      ["DELETE", { version: 1 }],
    ] as const) {
      const res = await request(app, { method, path: "/api/admin/education/not-a-uuid", body });
      expect(res.status, method).toBe(404);
      expect((await res.json()).error.code, method).toBe("not_found");
    }
    expect(db).not.toHaveBeenCalled();
  });

  it("[EDU-020] the body cap is 64 KB and a larger body answers 413 payload_too_large on every write", async () => {
    expect(EDUCATION_MAX_BODY_BYTES).toBe(64 * 1024);
    const app = createApp({ auth: fakeAuth(true) });
    const huge = { version: 1, education: { ...entry, degree: "x".repeat(64 * 1024) } };
    for (const route of ADMIN_ROUTES.filter((r) => r.method !== "GET")) {
      const res = await request(app, { ...route, body: huge });
      expect(res.status, `${route.method} ${route.path}`).toBe(413);
      expect((await res.json()).error.code).toBe("payload_too_large");
    }
  });

  it("[EDU-020] a body with an explicit Content-Length over 64 KB answers 413", async () => {
    const app = createApp({ auth: fakeAuth(true) });
    const bytes = new TextEncoder().encode(
      JSON.stringify({ ...entry, degree: "x".repeat(64 * 1024 + 10) }),
    );
    const res = await app.request(`${BASE}/api/admin/education`, {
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

  it("[EDU-020] a streamed body without Content-Length over 64 KB still answers 413", async () => {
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
    const res = await app.request(`${BASE}/api/admin/education/${ID}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Origin: BASE },
      body,
      // @ts-expect-error -- Node's fetch needs `duplex` for a streamed body
      duplex: "half",
    });
    expect(res.status).toBe(413);
  });

  it("[EDU-020] an invalid create body answers 400 validation_failed with field paths", async () => {
    const app = createApp({ auth: fakeAuth(true) });
    const res = await request(app, {
      method: "POST",
      path: "/api/admin/education",
      body: { ...entry, degree: " ", type: "diploma", location: "x".repeat(81) },
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: { code: string; issues: { path: string[] }[] } };
    expect(body.error.code).toBe("validation_failed");
    expect(body.error.issues.map((i) => i.path.join("."))).toEqual(
      expect.arrayContaining(["type", "degree", "location"]),
    );
    // The cross-field year rule runs once the fields themselves are valid.
    const years = await request(app, {
      method: "POST",
      path: "/api/admin/education",
      body: { ...entry, startYear: 2020, endYear: 2018 },
    });
    expect(years.status).toBe(400);
    const yearsBody = (await years.json()) as { error: { issues: { path: string[] }[] } };
    expect(yearsBody.error.issues.map((i) => i.path.join("."))).toEqual(["endYear"]);
  });

  it("[EDU-020] an invalid save body answers 400 validation_failed with paths under education", async () => {
    const app = createApp({ auth: fakeAuth(true) });
    const res = await request(app, {
      method: "PUT",
      path: `/api/admin/education/${ID}`,
      body: { version: 0, education: { ...entry, institution: "", extra: true } },
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: { code: string; issues: { path: string[] }[] } };
    expect(body.error.code).toBe("validation_failed");
    expect(body.error.issues.map((i) => i.path.join("."))).toEqual(
      expect.arrayContaining(["version", "education.institution", "education"]),
    );
  });

  it("[EDU-020] a reorder with a non-uuid or repeated id answers 400 with the field path, never reaching the database", async () => {
    const db = vi.fn(() => {
      throw new Error("an invalid order must not reach the database");
    });
    const app = createApp({ auth: fakeAuth(true), education: { db } });
    const bad = await request(app, {
      method: "PUT",
      path: "/api/admin/education/order",
      body: { ids: [ID, "not-a-uuid"], version: 0 },
    });
    expect(bad.status).toBe(400);
    const badBody = (await bad.json()) as { error: { code: string; issues: { path: string[] }[] } };
    expect(badBody.error.code).toBe("validation_failed");
    expect(badBody.error.issues.map((i) => i.path.join("."))).toContain("ids.1");
    const repeated = await request(app, {
      method: "PUT",
      path: "/api/admin/education/order",
      body: { ids: [ID, ID], version: 0 },
    });
    expect(repeated.status).toBe(400);
    expect((await repeated.json()).error.issues[0].path).toEqual(["ids"]);
    expect(db).not.toHaveBeenCalled();
  });

  it("[EDU-010] media processing refuses an SVG or a non-logo kind with 400 before any storage work", async () => {
    const getStorage = vi.fn(async () => {
      throw new Error("storage must not be resolved for an invalid body");
    });
    const app = createApp({ auth: fakeAuth(true), education: { getStorage } });
    for (const body of [
      { kind: "logo", key: "uploads/2026/00000000-0000-4000-8000-000000000101.svg" },
      { kind: "cover", key: "uploads/2026/00000000-0000-4000-8000-000000000101.png" },
    ]) {
      const res = await request(app, {
        method: "POST",
        path: "/api/admin/education/media/process",
        body,
      });
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect((await res.json()).error.code).toBe("validation_failed");
    }
    expect(getStorage).not.toHaveBeenCalled();
  });

  it("[EDU-023] the route table lists every admin education route as owner-only", () => {
    const routes = listAdminRoutes(createApp({ auth: neverCalled }));
    const education = routes.filter((r) => r.path.startsWith("/api/admin/education"));
    const expected = [
      "GET /api/admin/education",
      "POST /api/admin/education",
      "PUT /api/admin/education/order",
      "POST /api/admin/education/media/process",
      "GET /api/admin/education/:id",
      "PUT /api/admin/education/:id",
      "DELETE /api/admin/education/:id",
    ];
    for (const line of expected) {
      const [method, path] = line.split(" ");
      expect(education, line).toContainEqual({ method, path, guarded: true });
    }
    expect(education).toHaveLength(expected.length);
  });

  it("[EDU-021] GET /api/education returns the allow-listed payload with the public cache header", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-07T12:00:00Z"));
    const app = createApp({ education: { getVisible: async () => [publicEntry()] } });
    const res = await app.request(`${BASE}/api/education`);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe(PUBLIC_EDUCATION_CACHE_CONTROL);
    expect(PUBLIC_EDUCATION_CACHE_CONTROL).toBe("public, s-maxage=60, stale-while-revalidate=300");
    const { items } = (await res.json()) as { items: Record<string, unknown>[] };
    expect(items).toEqual([
      {
        type: "degree",
        degree: "BSc in Computer Science",
        institution: "Westbrook Institute of Technology",
        location: "Lisbon, Portugal",
        years: "2019 - 2023",
        programLine: "4-year program · Graduated 2023 · CGPA 3.50 / 4.00",
        result: "CGPA 3.50 / 4.00",
        logo: { url: `${MEDIA}/${LOGO}-w128.webp`, url2x: `${MEDIA}/${LOGO}-w256.webp` },
      },
    ]);
  });

  it("[EDU-021] each public entry has exactly the allow-listed keys even when the read carries more", async () => {
    const leaky = {
      ...publicEntry({ logo: null }),
      id: ID,
      version: 3,
      position: 0,
      visible: true,
      updatedAt: "2026-12-01T00:00:00.000Z",
      logoKey: `${LOGO}-w256.webp`,
      logoVariants: [{ key: `${LOGO}-w128.webp`, width: 128, height: 128 }],
    } as PublicEducation;
    const app = createApp({ education: { getVisible: async () => [leaky] } });
    const res = await app.request(`${BASE}/api/education`);
    const raw = await res.text();
    const { items } = JSON.parse(raw) as { items: Record<string, unknown>[] };
    expect(Object.keys(items[0]!).sort()).toEqual(PAYLOAD_KEYS);
    expect(items[0]!.logo).toBeNull();
    expect(raw).not.toContain(ID);
    expect(raw).not.toContain(LOGO);
    expect(raw).not.toContain("updatedAt");
    expect(raw).not.toContain("version");
  });

  it("[EDU-021] years and the program line follow the current year at request time", async () => {
    const ongoing = publicEntry({ type: "course", startYear: 2025, endYear: null, result: "" });
    const future = publicEntry({ startYear: 2024, endYear: 2027, result: "" });
    const app = createApp({ education: { getVisible: async () => [ongoing, future] } });
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-07T12:00:00Z"));
    const now = (await (await app.request(`${BASE}/api/education`)).json()) as {
      items: { years: string; programLine: string }[];
    };
    expect(now.items.map((i) => [i.years, i.programLine])).toEqual([
      ["2025 - Present", "Course · In progress"],
      ["2024 - 2027", "3-year program · Expected 2027"],
    ]);
    vi.setSystemTime(new Date("2028-01-02T12:00:00Z"));
    const later = (await (await app.request(`${BASE}/api/education`)).json()) as {
      items: { programLine: string }[];
    };
    expect(later.items[1]!.programLine).toBe("3-year program · Graduated 2027");
  });

  it("[EDU-021] the public list keeps the read's order and an empty read answers an empty list", async () => {
    const app = createApp({
      education: {
        getVisible: async () => [
          publicEntry({ degree: "First" }),
          publicEntry({ degree: "Second" }),
        ],
      },
    });
    const { items } = (await (await app.request(`${BASE}/api/education`)).json()) as {
      items: { degree: string }[];
    };
    expect(items.map((i) => i.degree)).toEqual(["First", "Second"]);
    const empty = createApp({ education: { getVisible: async () => [] } });
    const res = await empty.request(`${BASE}/api/education`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ items: [] });
  });
});
