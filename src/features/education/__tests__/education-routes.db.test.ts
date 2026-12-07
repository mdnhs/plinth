import { randomBytes } from "node:crypto";
import { Pool } from "pg";
import sharp from "sharp";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createAuth } from "@/features/auth";
import { cookiesFrom, createTestOwner, signInTestOwner } from "@/features/auth/testing";
import { createFakeStorage } from "@/features/storage/testing";
import { resetTestDb } from "@/server/db/test-helpers";
import { testDbNotReadyReason } from "@/server/db/test-ready";
import { StorageNotConfiguredError } from "@/server/errors";
import type { EducationInput } from "../schemas/education";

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
// Anything that falls back to `getDb()` reaches the test database, never `.env.local`.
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
    await probe.query("select 1 from education limit 1");
    await probe.query("select 1 from education_order limit 1");
    return undefined;
  } catch {
    return "education tables missing (run `pnpm db:migrate:test`)";
  } finally {
    await probe.end().catch(() => {});
  }
}

const notReady = await notReadyReason();
if (notReady) {
  const message = `Integration tests need a prepared test branch: ${notReady}`;
  if (process.env.CI) {
    it("[EDU-020] the test database is prepared in CI", () => {
      throw new Error(message);
    });
  } else {
    console.warn(`[skipped] ${message}`);
  }
}

const { getDb } = await import("@/server/db/client");
// The app imports every feature, so the default Education hooks (summary, nav count, Overview) are registered.
const { createApp } = await import("@/server/app");
const { seed } = await import("@/server/db/seed");
const { siteSettings, rateLimit: rateLimitTable } = await import("@/server/db/schema");
const { readSectionSummaries } = await import("@/features/sections");
const { readAdminNavCounts } = await import("@/features/admin-shell");

const BASE = "http://localhost:3000";
const UNKNOWN_ID = "00000000-0000-4000-8000-00000000ffff";
const MEDIA = "https://media.example";
const LOGO_BASE = "uploads/2026/00000000-0000-4000-8000-0000000000e1";
const LOGO = `${LOGO_BASE}-w256.webp`;

function entry(overrides: Partial<EducationInput> = {}): EducationInput {
  return {
    type: "degree",
    degree: "BSc in Computer Science",
    institution: "Westbrook Institute of Technology",
    location: "Lisbon, Portugal",
    startYear: 2019,
    endYear: 2023,
    result: "CGPA 3.50 / 4.00",
    logoKey: null,
    visible: true,
    ...overrides,
  };
}

async function png(width: number, height: number): Promise<Uint8Array> {
  const bytes = await sharp({
    create: { width, height, channels: 3, background: { r: 20, g: 120, b: 200 } },
  })
    .png()
    .toBuffer();
  return new Uint8Array(bytes);
}

type Created = { entry: { id: string; version: number; degree: string }; orderVersion: number };

describe.skipIf(Boolean(notReady))("education API routes", { timeout: 60_000 }, () => {
  const db = getDb();
  const auth = createAuth({
    db,
    secret: randomBytes(32).toString("hex"),
    baseURL: BASE,
    trustedOrigins: [BASE],
    production: false,
  });
  const storage = createFakeStorage();
  let storageConfigured = true;
  const processed: string[] = [];

  // The public route keeps its default read (the cached `getVisibleEducation`, on the test database here).
  const app = createApp({
    auth: () => auth,
    settings: { db: () => db },
    education: {
      db: () => db,
      getStorage: async () => {
        if (!storageConfigured) throw new StorageNotConfiguredError();
        return storage;
      },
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

  async function create(overrides: Partial<EducationInput> = {}): Promise<Created> {
    const res = await call("POST", "/admin/education", entry(overrides));
    expect(res.status).toBe(201);
    return (await res.json()) as Created;
  }

  beforeEach(async () => {
    await resetTestDb();
    revalidatedTags.length = 0;
    processed.length = 0;
    storage.objects.clear();
    storageConfigured = true;
    owner = await createTestOwner(auth);
    ownerId = owner.id;
    headers = {
      Cookie: await signInTestOwner(auth, owner),
      Origin: BASE,
      "Content-Type": "application/json",
    };
  });

  afterAll(async () => {
    await (db.$client as Pool).end().catch(() => {});
  });

  it("[EDU-020] the owner creates, lists, reads, saves and deletes an entry", async () => {
    const created = await create();
    expect(created.entry).toMatchObject({ degree: "BSc in Computer Science", version: 1 });
    expect(created.orderVersion).toBe(1);

    const list = await call("GET", "/admin/education");
    expect(list.status).toBe(200);
    const body = (await list.json()) as { items: { id: string }[]; orderVersion: number };
    expect(body.items.map((i) => i.id)).toEqual([created.entry.id]);
    expect(body.orderVersion).toBe(1);

    const one = await call("GET", `/admin/education/${created.entry.id}`);
    expect(one.status).toBe(200);
    expect((await one.json()).institution).toBe("Westbrook Institute of Technology");

    const saved = await call("PUT", `/admin/education/${created.entry.id}`, {
      version: 1,
      education: entry({ degree: "MSc in Computer Science" }),
    });
    expect(saved.status).toBe(200);
    expect((await saved.json()).entry).toMatchObject({
      degree: "MSc in Computer Science",
      version: 2,
    });

    const deleted = await call("DELETE", `/admin/education/${created.entry.id}`, { version: 2 });
    expect(deleted.status).toBe(200);
    // The answer carries the bumped order version, so the list's next reorder does not answer 409.
    expect(await deleted.json()).toEqual({ ok: true, orderVersion: 2 });
    expect((await call("GET", `/admin/education/${created.entry.id}`)).status).toBe(404);
  });

  it("[EDU-020] a session that has not passed the second factor answers 401 on every admin route", async () => {
    const created = await create();
    // Password step only: the account has TOTP, so this sign-in never becomes an owner session.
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
    const id = created.entry.id;
    for (const [method, path, body] of [
      ["GET", "/admin/education"],
      ["POST", "/admin/education", entry()],
      ["PUT", "/admin/education/order", { ids: [id], version: 1 }],
      ["POST", "/admin/education/media/process", { kind: "logo", key: "x" }],
      ["GET", `/admin/education/${id}`],
      ["PUT", `/admin/education/${id}`, { version: 1, education: entry() }],
      ["DELETE", `/admin/education/${id}`, { version: 1 }],
    ] as const) {
      const res = await call(method, path, body, pending);
      expect(res.status, `${method} ${path}`).toBe(401);
      expect((await res.json()).error.code).toBe("unauthorized");
    }
    // Nothing was written by the refused calls.
    const list = (await (await call("GET", "/admin/education")).json()) as { items: unknown[] };
    expect(list.items).toHaveLength(1);
  });

  it("[EDU-020] unknown ids answer 404 not_found on every id route", async () => {
    for (const [method, path, body] of [
      ["GET", `/admin/education/${UNKNOWN_ID}`],
      ["PUT", `/admin/education/${UNKNOWN_ID}`, { version: 1, education: entry() }],
      ["DELETE", `/admin/education/${UNKNOWN_ID}`, { version: 1 }],
    ] as const) {
      const res = await call(method, path, body);
      expect(res.status, `${method} ${path}`).toBe(404);
      expect((await res.json()).error.code).toBe("not_found");
    }
  });

  it("[EDU-020] a cross-origin write answers 403 and changes nothing", async () => {
    const created = await create();
    const res = await call(
      "PUT",
      `/admin/education/${created.entry.id}`,
      { version: 1, education: entry({ degree: "Forged" }) },
      { ...headers, Origin: "https://evil.example" },
    );
    expect(res.status).toBe(403);
    const one = await (await call("GET", `/admin/education/${created.entry.id}`)).json();
    expect(one).toMatchObject({ degree: "BSc in Computer Science", version: 1 });
  });

  it("[EDU-004] a stale version answers 409 version_conflict on save and delete and changes nothing", async () => {
    const created = await create();
    const first = await call("PUT", `/admin/education/${created.entry.id}`, {
      version: 1,
      education: entry({ degree: "First" }),
    });
    expect(first.status).toBe(200);
    revalidatedTags.length = 0;
    for (const [method, body] of [
      ["PUT", { version: 1, education: entry({ degree: "Second" }) }],
      ["DELETE", { version: 1 }],
    ] as const) {
      const res = await call(method, `/admin/education/${created.entry.id}`, body);
      expect(res.status, method).toBe(409);
      expect((await res.json()).error.code).toBe("version_conflict");
    }
    const state = await (await call("GET", `/admin/education/${created.entry.id}`)).json();
    expect(state).toMatchObject({ degree: "First", version: 2 });
    expect(revalidatedTags).toEqual([]);
  });

  it("[EDU-007] PUT /order rewrites the order; a stale version or another id set answers 409", async () => {
    const a = await create({ degree: "A" });
    const b = await create({ degree: "B" });
    const list = (await (await call("GET", "/admin/education")).json()) as {
      items: { id: string }[];
      orderVersion: number;
    };
    expect(list.items.map((i) => i.id)).toEqual([b.entry.id, a.entry.id]);

    const mismatched = await call("PUT", "/admin/education/order", {
      ids: [a.entry.id, UNKNOWN_ID],
      version: list.orderVersion,
    });
    expect(mismatched.status).toBe(409);
    expect((await mismatched.json()).error.code).toBe("version_conflict");

    revalidatedTags.length = 0;
    const ok = await call("PUT", "/admin/education/order", {
      ids: [a.entry.id, b.entry.id],
      version: list.orderVersion,
    });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ orderVersion: list.orderVersion + 1 });
    expect(revalidatedTags).toContain("education");

    const stale = await call("PUT", "/admin/education/order", {
      ids: [b.entry.id, a.entry.id],
      version: list.orderVersion,
    });
    expect(stale.status).toBe(409);
    const after = (await (await call("GET", "/admin/education")).json()) as {
      items: { id: string }[];
    };
    expect(after.items.map((i) => i.id)).toEqual([a.entry.id, b.entry.id]);
  });

  it("[EDU-021] the public API serves the visible entries with derived strings, logo URLs, no ids or keys", async () => {
    await seed(db);
    await db.update(siteSettings).set({ storagePublicBaseUrl: MEDIA });
    const created = await create({ logoKey: LOGO, result: "" });
    const res = await call("GET", "/education");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe(
      "public, s-maxage=60, stale-while-revalidate=300",
    );
    const raw = await res.text();
    const { items } = JSON.parse(raw) as { items: Record<string, unknown>[] };
    expect(items).toEqual([
      {
        type: "degree",
        degree: "BSc in Computer Science",
        institution: "Westbrook Institute of Technology",
        location: "Lisbon, Portugal",
        years: "2019 – 2023",
        programLine: "4-year program · Graduated 2023",
        result: "",
        logo: {
          url: `${MEDIA}/${LOGO_BASE}-w128.webp`,
          url2x: `${MEDIA}/${LOGO_BASE}-w256.webp`,
        },
      },
    ]);
    expect(raw).not.toContain(created.entry.id);
    expect(raw).not.toContain("version");
    expect(raw).not.toContain("updatedAt");
    expect(raw).not.toContain("position");
    // The logo appears only as its public URLs, never as a bare upload key.
    expect(raw.split(LOGO_BASE).length - 1).toBe(raw.split(`${MEDIA}/${LOGO_BASE}`).length - 1);
  });

  it("[EDU-008] the public API leaves out a hidden entry", async () => {
    await create({ degree: "Shown degree" });
    await create({ degree: "Hidden course", type: "course", visible: false });
    const raw = await (await call("GET", "/education")).text();
    const { items } = JSON.parse(raw) as { items: { degree: string }[] };
    expect(items.map((i) => i.degree)).toEqual(["Shown degree"]);
    expect(raw).not.toContain("Hidden course");
  });

  it("[EDU-008] the section summary counts only visible entries", async () => {
    await create({ degree: "Shown degree" });
    await create({ degree: "Hidden course", visible: false });
    expect((await readSectionSummaries()).education).toEqual({ text: "1 entry" });
  });

  it("[EDU-008] the admin nav count counts only visible entries and is left out when all are hidden", async () => {
    const shown = await create({ degree: "Shown degree" });
    await create({ degree: "Hidden course", visible: false });
    expect((await readAdminNavCounts())["/admin/education"]).toEqual({
      count: 1,
      summary: "1 entry",
    });
    await call("PUT", `/admin/education/${shown.entry.id}`, {
      version: 1,
      education: entry({ degree: "Shown degree", visible: false }),
    });
    expect((await readAdminNavCounts())["/admin/education"]).toBeUndefined();
  });

  it("[EDU-013] a save through the API that removes the logo revalidates and deletes the old objects", async () => {
    for (const width of [128, 256])
      await storage.put(`${LOGO_BASE}-w${width}.webp`, new Uint8Array([1]), "image/webp");
    const created = await create({ logoKey: LOGO });
    revalidatedTags.length = 0;
    const res = await call("PUT", `/admin/education/${created.entry.id}`, {
      version: 1,
      education: entry({ logoKey: null }),
    });
    expect(res.status).toBe(200);
    expect(revalidatedTags).toContain("education");
    expect(storage.objects.has(`${LOGO_BASE}-w128.webp`)).toBe(false);
    expect(storage.objects.has(LOGO)).toBe(false);
  });

  it("[EDU-010] POST /media/process turns an uploaded logo into the -w128 and -w256 variants", async () => {
    const key = "uploads/2026/00000000-0000-4000-8000-000000000101.png";
    await storage.put(key, await png(300, 200), "image/png");
    const res = await call("POST", "/admin/education/media/process", { kind: "logo", key });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { key: string; variants: { key: string }[] };
    expect(body.key).toMatch(/-w256\.webp$/);
    expect(body.variants.map((v) => v.key.match(/-w\d+\.webp$/)?.[0])).toEqual([
      "-w128.webp",
      "-w256.webp",
    ]);
    expect(storage.objects.has(key)).toBe(false);
    expect(processed).toEqual([ownerId]);
  });

  it("[EDU-010] an SVG key is refused with 400 and nothing is processed", async () => {
    const key = "uploads/2026/00000000-0000-4000-8000-000000000113.svg";
    await storage.put(
      key,
      new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'),
      "image/svg+xml",
    );
    const res = await call("POST", "/admin/education/media/process", { kind: "logo", key });
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("validation_failed");
    expect(processed).toEqual([]);
    expect(storage.objects.size).toBe(1);
  });

  it("[EDU-010] an object that is not an image answers 400 invalid_media and is deleted", async () => {
    const key = "uploads/2026/00000000-0000-4000-8000-000000000104.png";
    await storage.put(key, new TextEncoder().encode("not an image"), "image/png");
    const res = await call("POST", "/admin/education/media/process", { kind: "logo", key });
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("invalid_media");
    expect(storage.objects.has(key)).toBe(false);
  });

  it("[EDU-012] media processing answers 409 storage_not_configured without spending its budget", async () => {
    storageConfigured = false;
    const res = await call("POST", "/admin/education/media/process", {
      kind: "logo",
      key: "uploads/2026/00000000-0000-4000-8000-000000000105.png",
    });
    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe("storage_not_configured");
    expect(processed).toEqual([]);
  });

  it("[EDU-012] media processing answers 429 rate_limited with Retry-After when its budget is spent", async () => {
    const limited = createApp({
      auth: () => auth,
      settings: { db: () => db },
      education: {
        db: () => db,
        getStorage: async () => storage,
        rateLimit: async () => ({ ok: false, retryAfterSeconds: 42 }),
      },
    });
    const res = await limited.request(`${BASE}/api/admin/education/media/process`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        kind: "logo",
        key: "uploads/2026/00000000-0000-4000-8000-000000000106.png",
      }),
    });
    expect(res.status).toBe(429);
    expect((await res.json()).error.code).toBe("rate_limited");
    expect(res.headers.get("retry-after")).toBe("42");
  });

  it("[EDU-012] the education process route spends the real mediaProcess bucket, not the presign one", async () => {
    const realLimits = createApp({
      auth: () => auth,
      settings: { db: () => db },
      education: { db: () => db, getStorage: async () => storage },
    });
    const key = "uploads/2026/00000000-0000-4000-8000-000000000107.png";
    await storage.put(key, await png(300, 300), "image/png");
    const res = await realLimits.request(`${BASE}/api/admin/education/media/process`, {
      method: "POST",
      headers,
      body: JSON.stringify({ kind: "logo", key }),
    });
    expect(res.status).toBe(200);
    const rows = await db.select().from(rateLimitTable);
    expect(rows.find((r) => r.name === "media-process" && r.key === ownerId)?.count).toBe(1);
    expect(rows.find((r) => r.name === "upload" && r.key === ownerId)).toBeUndefined();
  });

  it("[EDU-012] presign answers 409 storage_not_configured for a logo upload", async () => {
    const res = await app.request(`${BASE}/api/admin/storage/presign`, {
      method: "POST",
      headers,
      body: JSON.stringify({ contentType: "image/png", size: 1000 }),
    });
    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe("storage_not_configured");
    // Unconfigured storage does not use up the upload budget.
    const rows = await db.select().from(rateLimitTable);
    expect(rows.find((r) => r.name === "upload" && r.key === ownerId)).toBeUndefined();
  });
});
