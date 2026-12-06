import { randomBytes } from "node:crypto";
import { Pool } from "pg";
import sharp from "sharp";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createAuth } from "@/features/auth";
import { createTestOwner, signInTestOwner } from "@/features/auth/testing";
import { createFakeStorage } from "@/features/storage/testing";
import { resetTestDb } from "@/server/db/test-helpers";
import { testDbNotReadyReason } from "@/server/db/test-ready";
import { StorageNotConfiguredError } from "@/server/errors";
import type { ExperienceEditable } from "../schemas/experience";

const revalidatedTags: string[] = [];
vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: (tag: string) => {
    revalidatedTags.push(tag);
  },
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
    await probe.query("select 1 from experience limit 1");
    await probe.query("select 1 from experience_order limit 1");
    return undefined;
  } catch {
    return "experience tables missing (run `pnpm db:migrate:test`)";
  } finally {
    await probe.end().catch(() => {});
  }
}

const notReady = await notReadyReason();
if (notReady) {
  const message = `Integration tests need a prepared test branch: ${notReady}`;
  if (process.env.CI) {
    it("[EXP-020] the test database is prepared in CI", () => {
      throw new Error(message);
    });
  } else {
    console.warn(`[skipped] ${message}`);
  }
}

const { getDb } = await import("@/server/db/client");
const { createApp } = await import("@/server/app");
const { emptyExperienceEditable } = await import("../schemas/experience");
const { seed } = await import("@/server/db/seed");
const { siteSettings } = await import("@/server/db/schema");
const { readPublishedExperience, readPublishedExperienceBySlug } = await import("../server/queries");
const { budgets } = await import("@/server/rate-limit/budgets");
const { limitMediaProcess, limitUploadPresign } = await import("@/server/rate-limit/upload");
const { rateLimit: rateLimitTable } = await import("@/server/db/schema");

const BASE = "http://localhost:3000";
const UNKNOWN_ID = "00000000-0000-4000-8000-00000000ffff";

function role(overrides: Partial<ExperienceEditable> = {}): ExperienceEditable {
  return {
    ...emptyExperienceEditable(),
    slug: "acme",
    role: "Software Engineer",
    company: "Acme",
    location: "Lisbon",
    startMonth: "2024-03",
    endMonth: "2025-06",
    summary: "Built the booking flow.",
    ...overrides,
  };
}

describe.skipIf(Boolean(notReady))("experience API routes", { timeout: 60_000 }, () => {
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
  const uploads: string[] = [];

  const app = createApp({
    auth: () => auth,
    settings: { db: () => db },
    experience: {
      db: () => db,
      getPublished: () => readPublishedExperience(db),
      getPublishedBySlug: (slug) => readPublishedExperienceBySlug(db, slug),
      getStorage: async () => {
        if (!storageConfigured) throw new StorageNotConfiguredError();
        return storage;
      },
      rateLimit: async (ownerId) => {
        uploads.push(ownerId);
        return { ok: true };
      },
    },
  });

  let headers: Record<string, string>;
  let ownerId: string;
  const call = (method: string, path: string, body?: unknown) =>
    app.request(`${BASE}/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  async function createRole(overrides: Partial<ExperienceEditable> = {}) {
    // No slug on create: it is generated from the company (EXP-007).
    const input: Partial<ExperienceEditable> = role(overrides);
    delete input.slug;
    const res = await call("POST", "/admin/experience", input);
    expect(res.status).toBe(201);
    return (await res.json()) as { id: string; version: number };
  }

  async function publishRole(overrides: Partial<ExperienceEditable> = {}) {
    const created = await createRole(overrides);
    const res = await call("POST", `/admin/experience/${created.id}/publish`, {
      version: created.version,
      experience: role(overrides),
    });
    expect(res.status).toBe(200);
    return (await res.json()) as { id: string; version: number };
  }

  beforeEach(async () => {
    await resetTestDb();
    revalidatedTags.length = 0;
    uploads.length = 0;
    storage.objects.clear();
    storageConfigured = true;
    const owner = await createTestOwner(auth);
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

  it("[EXP-020] the owner creates, lists and reads a role", async () => {
    const created = await createRole();
    const list = await call("GET", "/admin/experience");
    expect(list.status).toBe(200);
    const body = (await list.json()) as { items: { id: string; slug: string; status: string }[] };
    expect(body.items).toEqual([expect.objectContaining({ id: created.id, slug: "acme", status: "draft" })]);
    const one = await call("GET", `/admin/experience/${created.id}`);
    expect(one.status).toBe(200);
    expect((await one.json()).editing.company).toBe("Acme");
  });

  it("[EXP-020] unknown ids answer 404 not_found on every id route", async () => {
    const routes: [string, string, unknown?][] = [
      ["GET", `/admin/experience/${UNKNOWN_ID}`],
      ["PUT", `/admin/experience/${UNKNOWN_ID}/draft`, { version: 1, experience: role() }],
      ["POST", `/admin/experience/${UNKNOWN_ID}/publish`, { version: 1, experience: role() }],
      ["POST", `/admin/experience/${UNKNOWN_ID}/discard`, { version: 1 }],
      ["POST", `/admin/experience/${UNKNOWN_ID}/unpublish`, { version: 1 }],
      ["POST", `/admin/experience/${UNKNOWN_ID}/duplicate`],
      ["DELETE", `/admin/experience/${UNKNOWN_ID}`, { version: 1 }],
    ];
    for (const [method, path, body] of routes) {
      const res = await call(method, path, body);
      expect(res.status, `${method} ${path}`).toBe(404);
      expect((await res.json()).error.code).toBe("not_found");
    }
  });

  it("[EXP-006] an invalid body answers 400 validation_failed with field paths", async () => {
    const created = await createRole();
    const res = await call("PUT", `/admin/experience/${created.id}/draft`, {
      version: created.version,
      experience: role({ startMonth: "2025-06", endMonth: "2024-01", location: "x".repeat(81) }),
    });
    expect(res.status).toBe(400);
    const { error } = await res.json();
    expect(error.code).toBe("validation_failed");
    const paths = error.issues.map((i: { path: string[] }) => i.path.join("."));
    expect(paths).toContain("experience.location");
    expect(paths).toContain("experience.endMonth");
  });

  it("[EXP-006] publishing without the blocking fields answers 400 validation_failed", async () => {
    const created = await createRole();
    const res = await call("POST", `/admin/experience/${created.id}/publish`, {
      version: created.version,
      experience: role({ summary: "", company: "" }),
    });
    expect(res.status).toBe(400);
    const paths = (await res.json()).error.issues.map((i: { path: string[] }) => i.path.join("."));
    expect(paths).toEqual(expect.arrayContaining(["experience.summary", "experience.company"]));
  });

  it("[EXP-003] a stale version answers 409 version_conflict and changes nothing", async () => {
    const created = await createRole();
    const saved = await call("PUT", `/admin/experience/${created.id}/draft`, {
      version: created.version,
      experience: role({ summary: "First edit." }),
    });
    expect(saved.status).toBe(200);
    const stale = await call("PUT", `/admin/experience/${created.id}/draft`, {
      version: created.version,
      experience: role({ summary: "Lost edit." }),
    });
    expect(stale.status).toBe(409);
    expect((await stale.json()).error.code).toBe("version_conflict");
    const one = await (await call("GET", `/admin/experience/${created.id}`)).json();
    expect(one.editing.summary).toBe("First edit.");
  });

  it("[EXP-007] publishing a slug another role uses answers 409 slug_taken", async () => {
    await publishRole();
    const second = await createRole({ company: "Beta" });
    const res = await call("POST", `/admin/experience/${second.id}/publish`, {
      version: second.version,
      experience: role({ company: "Beta", slug: "acme" }),
    });
    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe("slug_taken");
  });

  it("[EXP-004] publish revalidates experience and the public API serves the role", async () => {
    await publishRole();
    expect(revalidatedTags).toContain("experience");
    const list = await call("GET", "/experience");
    expect(list.status).toBe(200);
    const { items } = await list.json();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ slug: "acme", company: "Acme" });
  });

  it("[EXP-021] the public API exposes no draft values and no storage keys", async () => {
    const published = await publishRole();
    const saved = await call("PUT", `/admin/experience/${published.id}/draft`, {
      version: published.version,
      experience: role({ summary: "Private draft summary." }),
    });
    expect(saved.status).toBe(200);
    await createRole({ company: "Hidden Draft Co" });
    const raw = await (await call("GET", "/experience")).text();
    expect(raw).not.toContain("Private draft summary.");
    expect(raw).not.toContain("Hidden Draft Co");
    expect(raw).not.toMatch(/"(logoKey|ogImageKey|key|draft)"/);
    const detail = await call("GET", "/experience/acme");
    expect(detail.status).toBe(200);
    expect(await detail.text()).not.toContain("Private draft summary.");
  });

  it("[EXP-021] logo, share image and gallery appear only as public URLs, never as bare keys", async () => {
    await seed(db);
    await db.update(siteSettings).set({ storagePublicBaseUrl: "https://media.example" });
    const u = (n: number, suffix: string) =>
      `uploads/2026/00000000-0000-4000-8000-${String(n).padStart(12, "0")}${suffix}.webp`;
    const keys = [u(1, "-w128"), u(1, "-w256"), u(2, "-og"), u(3, "-w480"), u(3, "-w960"), u(3, "-w1600")];
    await publishRole({
      logoKey: keys[1]!,
      logoVariants: [
        { key: keys[0]!, width: 128, height: 128 },
        { key: keys[1]!, width: 256, height: 256 },
      ],
      ogImageKey: keys[2]!,
      gallery: [
        {
          id: "p1",
          key: keys[5]!,
          variants: [
            { key: keys[3]!, width: 480, height: 300 },
            { key: keys[4]!, width: 960, height: 600 },
            { key: keys[5]!, width: 1600, height: 1000 },
          ],
          width: 1600,
          height: 1000,
          caption: "Booth",
        },
      ],
    });
    for (const path of ["/experience", "/experience/acme"]) {
      const raw = await (await call("GET", path)).text();
      expect(raw).not.toMatch(/"(logoKey|logoVariants|ogImageKey|key|draft)"/);
      for (const key of keys) {
        const anywhere = raw.split(key).length - 1;
        const asUrl = raw.split(`https://media.example/${key}`).length - 1;
        expect(anywhere, `${path} ${key}`).toBeGreaterThan(0);
        expect(asUrl, `${path} ${key}`).toBe(anywhere);
      }
    }
  });

  it("[EXP-021] an unpublished role's slug answers 404 on the public API", async () => {
    await createRole();
    const res = await call("GET", "/experience/acme");
    expect(res.status).toBe(404);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("[EXP-005] discard, move to drafts, duplicate and delete work through the API", async () => {
    const published = await publishRole();
    const drafted = await call("PUT", `/admin/experience/${published.id}/draft`, {
      version: published.version,
      experience: role({ summary: "Draft." }),
    });
    const afterDraft = (await drafted.json()) as { version: number };
    const discarded = await call("POST", `/admin/experience/${published.id}/discard`, {
      version: afterDraft.version,
    });
    expect(discarded.status).toBe(200);
    const afterDiscard = (await discarded.json()) as { version: number; hasDraft: boolean };
    expect(afterDiscard.hasDraft).toBe(false);

    const duplicated = await call("POST", `/admin/experience/${published.id}/duplicate`);
    expect(duplicated.status).toBe(201);
    const copy = (await duplicated.json()) as { id: string; version: number; status: string };
    expect(copy.status).toBe("draft");

    revalidatedTags.length = 0;
    const unpublished = await call("POST", `/admin/experience/${published.id}/unpublish`, {
      version: afterDiscard.version,
    });
    expect(unpublished.status).toBe(200);
    expect(revalidatedTags).toContain("experience");
    expect((await (await call("GET", "/experience")).json()).items).toEqual([]);

    const removed = await call("DELETE", `/admin/experience/${copy.id}`, { version: copy.version });
    expect(removed.status).toBe(200);
    expect((await call("GET", `/admin/experience/${copy.id}`)).status).toBe(404);
  });

  it("[EXP-008] PUT /order rewrites the order; a stale version or another id set answers 409", async () => {
    const a = await publishRole({ company: "Acme", slug: "acme" });
    const b = await publishRole({ company: "Beta", slug: "beta", startMonth: "2020-01", endMonth: "2021-01" });
    const list = (await (await call("GET", "/admin/experience")).json()) as {
      items: { id: string }[];
      orderVersion: number;
    };
    const reversed = list.items.map((i) => i.id).reverse();

    const mismatched = await call("PUT", "/admin/experience/order", {
      ids: [a.id],
      version: list.orderVersion,
    });
    expect(mismatched.status).toBe(409);

    revalidatedTags.length = 0;
    const ok = await call("PUT", "/admin/experience/order", { ids: reversed, version: list.orderVersion });
    expect(ok.status).toBe(200);
    expect((await ok.json()).orderVersion).toBe(list.orderVersion + 1);
    expect(revalidatedTags).toContain("experience");

    const stale = await call("PUT", "/admin/experience/order", { ids: reversed, version: list.orderVersion });
    expect(stale.status).toBe(409);
    const after = (await (await call("GET", "/admin/experience")).json()) as { items: { id: string }[] };
    expect(after.items.map((i) => i.id)).toEqual(reversed);
    expect(new Set(reversed)).toEqual(new Set([a.id, b.id]));
  });

  it("[EXP-010] POST /media/process turns an uploaded photo into WebP variants", async () => {
    const key = "uploads/2026/00000000-0000-4000-8000-000000000101.png";
    const bytes = await sharp({
      create: { width: 1200, height: 800, channels: 3, background: { r: 20, g: 120, b: 200 } },
    })
      .png()
      .toBuffer();
    await storage.put(key, new Uint8Array(bytes), "image/png");
    const res = await call("POST", "/admin/experience/media/process", { kind: "photo", key });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { key: string; variants: { key: string }[] };
    expect(body.key).toMatch(/-w1600\.webp$/);
    expect(body.variants.map((v) => v.key.match(/-w\d+\.webp$/)?.[0])).toEqual([
      "-w480.webp",
      "-w960.webp",
      "-w1600.webp",
    ]);
    expect(storage.objects.has(key)).toBe(false);
  });

  it("[EXP-010] POST /media/process turns a PNG logo (an SVG rasterised in the browser) into square WebP variants", async () => {
    const key = "uploads/2026/00000000-0000-4000-8000-000000000111.png";
    const bytes = await sharp({
      create: { width: 1024, height: 512, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .png()
      .toBuffer();
    await storage.put(key, new Uint8Array(bytes), "image/png");
    const res = await call("POST", "/admin/experience/media/process", { kind: "logo", key });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { key: string; variants: { key: string }[] };
    expect(body.variants.map((v) => v.key.match(/-w\d+\.webp$/)?.[0])).toEqual(["-w128.webp", "-w256.webp"]);
    expect(storage.objects.has(key)).toBe(false);
  });

  it("[EXP-010] SVG markup uploaded as a PNG logo answers 400 invalid_media and is deleted", async () => {
    const key = "uploads/2026/00000000-0000-4000-8000-000000000112.png";
    const markup = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="32"><script>alert(1)</script></svg>';
    await storage.put(key, new TextEncoder().encode(markup), "image/png");
    const res = await call("POST", "/admin/experience/media/process", { kind: "logo", key });
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("invalid_media");
    expect(storage.objects.has(key)).toBe(false);
  });

  it("[EXP-010] an SVG key is refused with 400 for every kind and nothing is processed", async () => {
    const key = "uploads/2026/00000000-0000-4000-8000-000000000113.svg";
    await storage.put(key, new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'), "image/svg+xml");
    for (const kind of ["photo", "logo", "og"]) {
      const res = await call("POST", "/admin/experience/media/process", { kind, key });
      expect(res.status, kind).toBe(400);
      expect((await res.json()).error.code, kind).toBe("validation_failed");
    }
    expect(uploads).toEqual([]);
    expect(storage.objects.size).toBe(1);
  });

  it("[EXP-004] publish, move to drafts, delete and reorder also revalidate profile (hero current role)", async () => {
    const published = await publishRole({ isCurrent: true, endMonth: null });
    expect(revalidatedTags).toEqual(expect.arrayContaining(["experience", "profile"]));

    const list = (await (await call("GET", "/admin/experience")).json()) as { orderVersion: number };
    revalidatedTags.length = 0;
    expect((await call("PUT", "/admin/experience/order", { ids: [published.id], version: list.orderVersion })).status).toBe(200);
    expect(revalidatedTags).toEqual(expect.arrayContaining(["experience", "profile"]));

    revalidatedTags.length = 0;
    const moved = await call("POST", `/admin/experience/${published.id}/unpublish`, { version: published.version });
    expect(moved.status).toBe(200);
    expect(revalidatedTags).toEqual(expect.arrayContaining(["experience", "profile"]));

    revalidatedTags.length = 0;
    const { version } = (await moved.json()) as { version: number };
    expect((await call("DELETE", `/admin/experience/${published.id}`, { version })).status).toBe(200);
    expect(revalidatedTags).toEqual(expect.arrayContaining(["experience", "profile"]));
  });

  it("[EXP-010] an object that is not an image answers 400 invalid_media", async () => {
    const key = "uploads/2026/00000000-0000-4000-8000-000000000102.png";
    await storage.put(key, new TextEncoder().encode("not an image"), "image/png");
    const res = await call("POST", "/admin/experience/media/process", { kind: "photo", key });
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("invalid_media");
  });

  it("[EXP-012] media processing answers 409 storage_not_configured without spending its budget", async () => {
    storageConfigured = false;
    const res = await call("POST", "/admin/experience/media/process", {
      kind: "photo",
      key: "uploads/2026/00000000-0000-4000-8000-000000000103.png",
    });
    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe("storage_not_configured");
    expect(uploads).toEqual([]);
  });

  it("[EXP-012] media processing is rate limited and answers 429 when its budget is spent", async () => {
    const limited = createApp({
      auth: () => auth,
      settings: { db: () => db },
      experience: {
        db: () => db,
        getStorage: async () => storage,
        rateLimit: async () => ({ ok: false, retryAfterSeconds: 42 }),
      },
    });
    const res = await limited.request(`${BASE}/api/admin/experience/media/process`, {
      method: "POST",
      headers,
      body: JSON.stringify({ kind: "photo", key: "uploads/2026/00000000-0000-4000-8000-000000000104.png" }),
    });
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("42");
  });

  it("[EXP-090] presign and media processing have separate hourly budgets: a full gallery plus logo, share image, avatar and resume fits", async () => {
    // Real limiter on the test branch with the real budgets: one presign per file, one process per image.
    const files = 20 + 1 + 1 + 1 + 1; // gallery, logo, share image, avatar, resume
    const images = files - 1; // the resume PDF is not processed
    for (let i = 0; i < files; i++) expect((await limitUploadPresign(ownerId, { db })).ok).toBe(true);
    for (let i = 0; i < images; i++) expect((await limitMediaProcess(ownerId, { db })).ok).toBe(true);
    // Abuse protection stays: each bucket still runs out within the hour.
    for (let i = files; i < budgets.upload.limit; i++) await limitUploadPresign(ownerId, { db });
    expect((await limitUploadPresign(ownerId, { db })).ok).toBe(false);
    for (let i = images; i < budgets.mediaProcess.limit; i++) await limitMediaProcess(ownerId, { db });
    expect((await limitMediaProcess(ownerId, { db })).ok).toBe(false);
  });

  it("[EXP-090] media processing counts against its own bucket, so a spent presign budget does not block processing", async () => {
    const realLimits = createApp({
      auth: () => auth,
      settings: { db: () => db },
      experience: { db: () => db, getStorage: async () => storage },
    });
    for (let i = 0; i < budgets.upload.limit; i++) await limitUploadPresign(ownerId, { db });
    const key = "uploads/2026/00000000-0000-4000-8000-000000000105.png";
    await storage.put(key, new TextEncoder().encode("not an image"), "image/png");
    const res = await realLimits.request(`${BASE}/api/admin/experience/media/process`, {
      method: "POST",
      headers,
      body: JSON.stringify({ kind: "photo", key }),
    });
    expect(res.status).toBe(400);
    const rows = await db.select().from(rateLimitTable);
    expect(rows.find((r) => r.name === "media-process" && r.key === ownerId)?.count).toBe(1);
    expect(rows.find((r) => r.name === "upload" && r.key === ownerId)?.count).toBe(budgets.upload.limit);
  });
});
