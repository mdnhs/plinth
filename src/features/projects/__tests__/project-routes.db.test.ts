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
import type { ProjectEditable } from "../schemas/project";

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
    await probe.query("select 1 from project limit 1");
    await probe.query("select 1 from project_order limit 1");
    return undefined;
  } catch {
    return "project tables missing (run `pnpm db:migrate:test`)";
  } finally {
    await probe.end().catch(() => {});
  }
}

const notReady = await notReadyReason();
if (notReady) {
  const message = `Integration tests need a prepared test branch: ${notReady}`;
  if (process.env.CI) {
    it("[PRJ-020] the test database is prepared in CI", () => {
      throw new Error(message);
    });
  } else {
    console.warn(`[skipped] ${message}`);
  }
}

const { getDb } = await import("@/server/db/client");
const { createApp } = await import("@/server/app");
const { emptyProjectEditable } = await import("../schemas/project");
const { seed } = await import("@/server/db/seed");
const { siteSettings, rateLimit: rateLimitTable } = await import("@/server/db/schema");
const { readPublishedProjects, readPublishedProjectBySlug } = await import("../server/queries");
const { budgets } = await import("@/server/rate-limit/budgets");
const { limitMediaProcess, limitUploadPresign } = await import("@/server/rate-limit/upload");

const BASE = "http://localhost:3000";
const UNKNOWN_ID = "00000000-0000-4000-8000-00000000ffff";
const COVER = "uploads/2026/00000000-0000-4000-8000-00000000c0de-w1600.webp";
const MEDIA = "https://media.example";

function project(overrides: Partial<ProjectEditable> = {}): ProjectEditable {
  return {
    ...emptyProjectEditable(),
    slug: "skyvoya",
    name: "Skyvoya",
    role: "Lead engineer",
    category: "Web apps",
    year: 2025,
    summary: "A booking app.",
    coverKey: COVER,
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

describe.skipIf(Boolean(notReady))("projects API routes", { timeout: 60_000 }, () => {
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

  const app = createApp({
    auth: () => auth,
    settings: { db: () => db },
    projects: {
      db: () => db,
      getPublished: () => readPublishedProjects(db),
      getPublishedBySlug: (slug) => readPublishedProjectBySlug(db, slug),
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
  const call = (method: string, path: string, body?: unknown) =>
    app.request(`${BASE}/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  async function createProject(overrides: Partial<ProjectEditable> = {}) {
    // No slug on create: it is generated from the name (PRJ-008).
    const input: Partial<ProjectEditable> = project(overrides);
    delete input.slug;
    const res = await call("POST", "/admin/projects", input);
    expect(res.status).toBe(201);
    return (await res.json()) as { id: string; version: number; editing: { slug: string } };
  }

  async function publishProject(overrides: Partial<ProjectEditable> = {}) {
    const created = await createProject(overrides);
    const res = await call("POST", `/admin/projects/${created.id}/publish`, {
      version: created.version,
      project: project({ slug: created.editing.slug, ...overrides }),
    });
    expect(res.status).toBe(200);
    return (await res.json()) as { id: string; version: number };
  }

  beforeEach(async () => {
    await resetTestDb();
    revalidatedTags.length = 0;
    processed.length = 0;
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

  it("[PRJ-020] the owner creates, lists and reads a project", async () => {
    const created = await createProject();
    const list = await call("GET", "/admin/projects");
    expect(list.status).toBe(200);
    const body = (await list.json()) as { items: { id: string; slug: string; status: string }[] };
    expect(body.items).toEqual([
      expect.objectContaining({ id: created.id, slug: "skyvoya", status: "draft" }),
    ]);
    const one = await call("GET", `/admin/projects/${created.id}`);
    expect(one.status).toBe(200);
    expect((await one.json()).editing.name).toBe("Skyvoya");
  });

  it("[PRJ-020] unknown ids answer 404 not_found on every id route", async () => {
    const routes: [string, string, unknown?][] = [
      ["GET", `/admin/projects/${UNKNOWN_ID}`],
      ["PUT", `/admin/projects/${UNKNOWN_ID}/draft`, { version: 1, project: project() }],
      ["POST", `/admin/projects/${UNKNOWN_ID}/publish`, { version: 1, project: project() }],
      ["POST", `/admin/projects/${UNKNOWN_ID}/discard`, { version: 1 }],
      ["POST", `/admin/projects/${UNKNOWN_ID}/unpublish`, { version: 1 }],
      ["POST", `/admin/projects/${UNKNOWN_ID}/duplicate`],
      ["DELETE", `/admin/projects/${UNKNOWN_ID}`, { version: 1 }],
    ];
    for (const [method, path, body] of routes) {
      const res = await call(method, path, body);
      expect(res.status, `${method} ${path}`).toBe(404);
      expect((await res.json()).error.code).toBe("not_found");
    }
  });

  it("[PRJ-006] an invalid body answers 400 validation_failed with field paths", async () => {
    const created = await createProject();
    const res = await call("PUT", `/admin/projects/${created.id}/draft`, {
      version: created.version,
      project: project({
        year: 1989,
        liveUrl: "ftp://skyvoya.example",
        impact: "x".repeat(61),
        stack: ["React", "react"],
      }),
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as {
      error: { code: string; issues: { path: string[] }[] };
    };
    expect(body.error.code).toBe("validation_failed");
    const paths = body.error.issues.map((i) => i.path.join("."));
    expect(paths).toEqual(
      expect.arrayContaining([
        "project.year",
        "project.liveUrl",
        "project.impact",
        "project.stack.1",
      ]),
    );
  });

  it("[PRJ-004] publishing without the blocking fields answers 400 validation_failed naming them", async () => {
    const created = await createProject();
    const res = await call("POST", `/admin/projects/${created.id}/publish`, {
      version: created.version,
      project: project({ summary: "", coverKey: null }),
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: { code: string; issues: { path: string[] }[] } };
    expect(body.error.code).toBe("validation_failed");
    expect(body.error.issues.map((i) => i.path.join("."))).toEqual(
      expect.arrayContaining(["project.summary", "project.coverKey"]),
    );
    expect(revalidatedTags).toEqual([]);
  });

  it("[PRJ-003] a stale version answers 409 version_conflict and changes nothing", async () => {
    const created = await createProject();
    const first = await call("PUT", `/admin/projects/${created.id}/draft`, {
      version: created.version,
      project: project({ name: "First" }),
    });
    expect(first.status).toBe(200);
    for (const [method, path, body] of [
      [
        "PUT",
        `/admin/projects/${created.id}/draft`,
        { version: created.version, project: project({ name: "Second" }) },
      ],
      [
        "POST",
        `/admin/projects/${created.id}/publish`,
        { version: created.version, project: project() },
      ],
      ["POST", `/admin/projects/${created.id}/discard`, { version: created.version }],
      ["POST", `/admin/projects/${created.id}/unpublish`, { version: created.version }],
      ["DELETE", `/admin/projects/${created.id}`, { version: created.version }],
    ] as const) {
      const res = await call(method, path, body);
      expect(res.status, `${method} ${path}`).toBe(409);
      expect((await res.json()).error.code).toBe("version_conflict");
    }
    const state = await (await call("GET", `/admin/projects/${created.id}`)).json();
    expect(state.editing.name).toBe("First");
  });

  it("[PRJ-008] publishing a slug another project uses answers 409 slug_taken", async () => {
    await publishProject({ name: "Skyvoya" });
    const other = await createProject({ name: "Tripwell" });
    const res = await call("POST", `/admin/projects/${other.id}/publish`, {
      version: other.version,
      project: project({ name: "Tripwell", slug: "skyvoya" }),
    });
    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe("slug_taken");
  });

  it("[PRJ-021] publish revalidates projects and the public API serves the project", async () => {
    await publishProject();
    expect(revalidatedTags).toEqual(expect.arrayContaining(["projects", "profile"]));
    const res = await call("GET", "/projects");
    expect(res.status).toBe(200);
    const { items } = (await res.json()) as { items: { slug: string }[] };
    expect(items.map((p) => p.slug)).toEqual(["skyvoya"]);
    const one = await call("GET", "/projects/skyvoya");
    expect(one.status).toBe(200);
    expect((await one.json()).name).toBe("Skyvoya");
  });

  it("[PRJ-021] the public API exposes no draft values, no ids and no storage keys", async () => {
    await seed(db);
    await db.update(siteSettings).set({ storagePublicBaseUrl: MEDIA });
    const photoKey = "uploads/2026/00000000-0000-4000-8000-0000000000a1-w1600.webp";
    const published = await publishProject({
      gallery: [
        {
          id: "p1",
          key: photoKey,
          variants: [{ key: photoKey, width: 1600, height: 1000 }],
          width: 1600,
          height: 1000,
          caption: "Flow",
        },
      ],
      details: {
        type: "doc",
        content: [
          {
            type: "image",
            attrs: { src: photoKey, alt: "Flow", width: 1600, height: 1000, decorative: false },
          },
        ],
      } as ProjectEditable["details"],
    });
    await call("PUT", `/admin/projects/${published.id}/draft`, {
      version: published.version,
      project: project({ name: "Secret draft name" }),
    });
    for (const path of ["/projects", "/projects/skyvoya"]) {
      const raw = await (await call("GET", path)).text();
      expect(raw, path).not.toContain("Secret draft name");
      expect(raw, path).not.toContain(published.id);
      expect(raw, path).not.toContain("updatedAt");
      for (const key of [COVER, photoKey]) {
        const anywhere = raw.split(key).length - 1;
        const asUrl = raw.split(`${MEDIA}/${key}`).length - 1;
        expect(anywhere, `${path} ${key}`).toBeGreaterThan(0);
        expect(anywhere, `${path} ${key}`).toBe(asUrl);
      }
    }
  });

  it("[PRJ-021] an unpublished project's slug answers 404 (not cached) on the public API", async () => {
    await createProject();
    const res = await call("GET", "/projects/skyvoya");
    expect(res.status).toBe(404);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("[PRJ-008] an old slug answers 308 to the current API URL with no-store", async () => {
    const published = await publishProject();
    const res = await call("POST", `/admin/projects/${published.id}/publish`, {
      version: published.version,
      project: project({ slug: "skyvoya-travel" }),
    });
    expect(res.status).toBe(200);
    const old = await call("GET", "/projects/skyvoya");
    expect(old.status).toBe(308);
    expect(old.headers.get("location")).toBe("/api/projects/skyvoya-travel");
    expect(old.headers.get("cache-control")).toBe("no-store");
  });

  it("[PRJ-022] a case-study-off project is listed without details and its slug answers 404", async () => {
    await publishProject({
      showCaseStudy: false,
      details: {
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "text", text: "NDA" }] }],
      },
    });
    const list = await call("GET", "/projects");
    const raw = await list.text();
    expect(raw).toContain("skyvoya");
    expect(raw).not.toContain("NDA");
    const one = await call("GET", "/projects/skyvoya");
    expect(one.status).toBe(404);
    expect(one.headers.get("cache-control")).toBe("no-store");
  });

  it("[PRJ-005] discard, move to drafts, duplicate and delete work through the API", async () => {
    const published = await publishProject();
    const draft = await call("PUT", `/admin/projects/${published.id}/draft`, {
      version: published.version,
      project: project({ name: "Draft" }),
    });
    const saved = (await draft.json()) as { version: number };
    const discard = await call("POST", `/admin/projects/${published.id}/discard`, {
      version: saved.version,
    });
    expect(discard.status).toBe(200);
    const discarded = (await discard.json()) as { version: number; hasDraft: boolean };
    expect(discarded.hasDraft).toBe(false);

    revalidatedTags.length = 0;
    const unpublish = await call("POST", `/admin/projects/${published.id}/unpublish`, {
      version: discarded.version,
    });
    expect(unpublish.status).toBe(200);
    const unpublished = (await unpublish.json()) as { version: number; status: string };
    expect(unpublished.status).toBe("draft");
    expect(revalidatedTags).toContain("projects");

    const dup = await call("POST", `/admin/projects/${published.id}/duplicate`);
    expect(dup.status).toBe(201);
    expect((await dup.json()).editing.name).toBe("Skyvoya (copy)");

    const del = await call("DELETE", `/admin/projects/${published.id}`, {
      version: unpublished.version,
    });
    expect(del.status).toBe(200);
    expect((await call("GET", `/admin/projects/${published.id}`)).status).toBe(404);
  });

  it("[PRJ-009] PUT /order rewrites the order; a stale version or another id set answers 409", async () => {
    const a = await publishProject({ name: "Skyvoya" });
    const b = await publishProject({ name: "Tripwell" });
    const list = (await (await call("GET", "/admin/projects")).json()) as {
      items: { id: string }[];
      orderVersion: number;
    };
    const reversed = list.items.map((i) => i.id).reverse();
    const mismatched = await call("PUT", "/admin/projects/order", {
      ids: [a.id],
      version: list.orderVersion,
    });
    expect(mismatched.status).toBe(409);

    revalidatedTags.length = 0;
    const ok = await call("PUT", "/admin/projects/order", {
      ids: reversed,
      version: list.orderVersion,
    });
    expect(ok.status).toBe(200);
    expect((await ok.json()).orderVersion).toBe(list.orderVersion + 1);
    expect(revalidatedTags).toContain("projects");

    const stale = await call("PUT", "/admin/projects/order", {
      ids: reversed,
      version: list.orderVersion,
    });
    expect(stale.status).toBe(409);
    const after = (await (await call("GET", "/admin/projects")).json()) as {
      items: { id: string }[];
    };
    expect(after.items.map((i) => i.id)).toEqual(reversed);
    expect(new Set(reversed)).toEqual(new Set([a.id, b.id]));
  });

  it("[PRJ-023] bulk answers 200 with per-item results for a stale version and a failing publish", async () => {
    const ready = await createProject({ name: "Ready" });
    const stale = await createProject({ name: "Stale" });
    const failing = await createProject({ name: "Empty", coverKey: null });
    revalidatedTags.length = 0;
    const res = await call("POST", "/admin/projects/bulk", {
      action: "publish",
      items: [
        { id: ready.id, version: ready.version },
        { id: stale.id, version: stale.version + 1 },
        { id: failing.id, version: failing.version },
        { id: UNKNOWN_ID, version: 1 },
      ],
    });
    expect(res.status).toBe(200);
    const { results } = (await res.json()) as {
      results: {
        id: string;
        ok: boolean;
        code?: string;
        version?: number;
        issues?: { path: string[] }[];
      }[];
    };
    expect(results.map((r) => [r.id, r.ok, r.ok ? r.version : r.code])).toEqual([
      [ready.id, true, ready.version + 1],
      [stale.id, false, "version_conflict"],
      [failing.id, false, "validation_failed"],
      [UNKNOWN_ID, false, "not_found"],
    ]);
    expect(results[2]!.issues!.map((i) => i.path.join("."))).toEqual(["coverKey"]);
    // One revalidation for the batch.
    expect(revalidatedTags.filter((t) => t === "projects")).toHaveLength(1);
    const { items } = (await (await call("GET", "/projects")).json()) as {
      items: { name: string }[];
    };
    expect(items.map((p) => p.name)).toEqual(["Ready"]);
  });

  it("[PRJ-023] bulk move to drafts and delete report each item and leave stale ones untouched", async () => {
    const a = await publishProject({ name: "Skyvoya" });
    const b = await publishProject({ name: "Tripwell" });
    const res = await call("POST", "/admin/projects/bulk", {
      action: "unpublish",
      items: [
        { id: a.id, version: a.version },
        { id: b.id, version: b.version - 1 },
      ],
    });
    const { results } = (await res.json()) as { results: { ok: boolean; version?: number }[] };
    expect(results.map((r) => r.ok)).toEqual([true, false]);
    const del = await call("POST", "/admin/projects/bulk", {
      action: "delete",
      items: [
        { id: a.id, version: results[0]!.version },
        { id: b.id, version: 1 },
      ],
    });
    const deleted = (await del.json()) as { results: { ok: boolean; version?: number | null }[] };
    expect(deleted.results).toEqual([
      { id: a.id, ok: true, version: null },
      { id: b.id, ok: false, code: "version_conflict" },
    ]);
    expect((await call("GET", `/admin/projects/${b.id}`)).status).toBe(200);
  });

  it("[PRJ-013] a publish through the API deletes the cover it dropped once nothing references it", async () => {
    const old = "uploads/2026/00000000-0000-4000-8000-0000000000b1-w1600.webp";
    await storage.put(old, new Uint8Array([1]), "image/webp");
    const published = await publishProject({ coverKey: old });
    expect(storage.objects.has(old)).toBe(true);
    const res = await call("POST", `/admin/projects/${published.id}/publish`, {
      version: published.version,
      project: project({ coverKey: COVER }),
    });
    expect(res.status).toBe(200);
    expect(storage.objects.has(old)).toBe(false);
  });

  it("[PRJ-010] POST /media/process turns an uploaded photo into WebP variants", async () => {
    const key = "uploads/2026/00000000-0000-4000-8000-000000000101.png";
    await storage.put(key, await png(1200, 800), "image/png");
    const res = await call("POST", "/admin/projects/media/process", { kind: "photo", key });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { key: string; variants: { key: string }[] };
    expect(body.key).toMatch(/-w1600\.webp$/);
    expect(body.variants.map((v) => v.key.match(/-w\d+\.webp$/)?.[0])).toEqual([
      "-w480.webp",
      "-w960.webp",
      "-w1600.webp",
    ]);
    expect(storage.objects.has(key)).toBe(false);
    expect(processed).toEqual([ownerId]);
  });

  it("[PRJ-010] a cover narrower than 1600 px answers 400 invalid_media and the upload is deleted", async () => {
    const key = "uploads/2026/00000000-0000-4000-8000-000000000102.png";
    await storage.put(key, await png(1599, 1066), "image/png");
    const res = await call("POST", "/admin/projects/media/process", { kind: "cover", key });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: { code: string; message: string; reason: string } };
    expect(body.error).toMatchObject({
      code: "invalid_media",
      message: "Use an image at least 1600 px wide",
    });
    expect(storage.objects.has(key)).toBe(false);
  });

  it("[PRJ-010] a share image becomes one 1200x630 -og variant", async () => {
    const key = "uploads/2026/00000000-0000-4000-8000-000000000103.png";
    await storage.put(key, await png(1600, 1000), "image/png");
    const res = await call("POST", "/admin/projects/media/process", { kind: "og", key });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      key: string;
      variants: { width: number; height: number }[];
    };
    expect(body.key).toMatch(/-og\.webp$/);
    expect(body.variants).toEqual([expect.objectContaining({ width: 1200, height: 630 })]);
  });

  it("[PRJ-010] an SVG key is refused with 400 for every kind and nothing is processed", async () => {
    const key = "uploads/2026/00000000-0000-4000-8000-000000000113.svg";
    await storage.put(
      key,
      new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'),
      "image/svg+xml",
    );
    for (const kind of ["cover", "photo", "og"]) {
      const res = await call("POST", "/admin/projects/media/process", { kind, key });
      expect(res.status, kind).toBe(400);
      expect((await res.json()).error.code, kind).toBe("validation_failed");
    }
    expect(processed).toEqual([]);
    expect(storage.objects.size).toBe(1);
  });

  it("[PRJ-010] an object that is not an image answers 400 invalid_media", async () => {
    const key = "uploads/2026/00000000-0000-4000-8000-000000000104.png";
    await storage.put(key, new TextEncoder().encode("not an image"), "image/png");
    const res = await call("POST", "/admin/projects/media/process", { kind: "photo", key });
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("invalid_media");
  });

  it("[PRJ-012] media processing answers 409 storage_not_configured without spending its budget", async () => {
    storageConfigured = false;
    const res = await call("POST", "/admin/projects/media/process", {
      kind: "cover",
      key: "uploads/2026/00000000-0000-4000-8000-000000000105.png",
    });
    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe("storage_not_configured");
    expect(processed).toEqual([]);
  });

  it("[PRJ-012] media processing answers 429 rate_limited with Retry-After when its budget is spent", async () => {
    const limited = createApp({
      auth: () => auth,
      settings: { db: () => db },
      projects: {
        db: () => db,
        getStorage: async () => storage,
        rateLimit: async () => ({ ok: false, retryAfterSeconds: 42 }),
      },
    });
    const res = await limited.request(`${BASE}/api/admin/projects/media/process`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        kind: "photo",
        key: "uploads/2026/00000000-0000-4000-8000-000000000106.png",
      }),
    });
    expect(res.status).toBe(429);
    expect((await res.json()).error.code).toBe("rate_limited");
    expect(res.headers.get("retry-after")).toBe("42");
  });

  it("[PRJ-012] a full project (cover, 20 photos, share image: 22 files) fits the real hourly budgets", async () => {
    // Real limiter on the test branch with the real budgets: one presign and one process per image.
    const files = 1 + 20 + 1;
    for (let i = 0; i < files; i++)
      expect((await limitUploadPresign(ownerId, { db })).ok, `presign ${i}`).toBe(true);
    for (let i = 0; i < files; i++)
      expect((await limitMediaProcess(ownerId, { db })).ok, `process ${i}`).toBe(true);
    // Abuse protection stays: each bucket still runs out within the hour.
    for (let i = files; i < budgets.upload.limit; i++) await limitUploadPresign(ownerId, { db });
    expect((await limitUploadPresign(ownerId, { db })).ok).toBe(false);
    for (let i = files; i < budgets.mediaProcess.limit; i++)
      await limitMediaProcess(ownerId, { db });
    expect((await limitMediaProcess(ownerId, { db })).ok).toBe(false);
  });

  it("[PRJ-012] the projects process route spends the real mediaProcess bucket, not the presign one", async () => {
    const realLimits = createApp({
      auth: () => auth,
      settings: { db: () => db },
      projects: { db: () => db, getStorage: async () => storage },
    });
    const key = "uploads/2026/00000000-0000-4000-8000-000000000107.png";
    await storage.put(key, await png(1600, 1000), "image/png");
    const res = await realLimits.request(`${BASE}/api/admin/projects/media/process`, {
      method: "POST",
      headers,
      body: JSON.stringify({ kind: "cover", key }),
    });
    expect(res.status).toBe(200);
    const rows = await db.select().from(rateLimitTable);
    expect(rows.find((r) => r.name === "media-process" && r.key === ownerId)?.count).toBe(1);
    expect(rows.find((r) => r.name === "upload" && r.key === ownerId)).toBeUndefined();
  });
});
