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
import type { TechnologyInput } from "../schemas/tech-stack";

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
    for (const table of ["tech_stack_groups", "technologies", "tech_stack_settings"]) {
      await probe.query(`select 1 from ${table} limit 1`);
    }
    return undefined;
  } catch {
    return "tech stack tables missing (run `pnpm db:migrate:test`)";
  } finally {
    await probe.end().catch(() => {});
  }
}

const notReady = await notReadyReason();
if (notReady) {
  const message = `Integration tests need a prepared test branch: ${notReady}`;
  if (process.env.CI) {
    it("[TEC-020] the test database is prepared in CI", () => {
      throw new Error(message);
    });
  } else {
    console.warn(`[skipped] ${message}`);
  }
}

const { getDb } = await import("@/server/db/client");
// The app imports every feature, so the default tech stack hooks (summary, nav count, Overview) are registered.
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
const DISPLAY = {
  autoScroll: false,
  showNames: true,
  grayscaleUntilHover: false,
  scrollSpeed: "slow",
} as const;

async function png(width: number, height: number): Promise<Uint8Array> {
  const bytes = await sharp({
    create: { width, height, channels: 3, background: { r: 20, g: 120, b: 200 } },
  })
    .png()
    .toBuffer();
  return new Uint8Array(bytes);
}

type Group = { id: string; name: string; version: number };
type Tech = { id: string; name: string; version: number; groupId: string; position: number };
type Admin = {
  groups: (Group & { technologies: Tech[] })[];
  groupsVersion: number;
  settingsVersion: number;
};

describe.skipIf(Boolean(notReady))("tech stack API routes", { timeout: 60_000 }, () => {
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

  // The public route keeps its default read (the cached `getVisibleTechStack`, on the test database here).
  const app = createApp({
    auth: () => auth,
    settings: { db: () => db },
    storage: {
      getStorage: async () => {
        if (!storageConfigured) throw new StorageNotConfiguredError();
        return storage;
      },
    },
    techStack: {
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
  const errorCode = async (res: Response) =>
    ((await res.json()) as { error: { code: string } }).error.code;
  const admin = async () => (await (await call("GET", "/admin/tech-stack")).json()) as Admin;

  async function group(name: string): Promise<Group> {
    const res = await call("POST", "/admin/tech-stack/groups", { name });
    expect(res.status).toBe(201);
    return ((await res.json()) as { group: Group }).group;
  }

  function input(groupId: string, overrides: Partial<TechnologyInput> = {}): TechnologyInput {
    return { name: "Next.js", groupId, monogram: "", logoKey: null, visible: true, ...overrides };
  }

  async function create(groupId: string, overrides: Partial<TechnologyInput> = {}): Promise<Tech> {
    const res = await call("POST", "/admin/tech-stack/technologies", input(groupId, overrides));
    expect(res.status).toBe(201);
    return ((await res.json()) as { technology: Tech }).technology;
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

  it("[TEC-020] the owner creates, lists, reads, saves, moves and deletes groups and technologies; answers carry the bumped versions", async () => {
    const created = await call("POST", "/admin/tech-stack/groups", { name: "Frontend" });
    expect(created.status).toBe(201);
    const { group: frontend, groupsVersion } = (await created.json()) as {
      group: Group;
      groupsVersion: number;
    };
    expect(frontend).toMatchObject({ name: "Frontend", version: 1, technologies: [] });
    expect(groupsVersion).toBe(1);
    const backend = await group("Backend & data");

    const tech = await call("POST", "/admin/tech-stack/technologies", input(frontend.id));
    expect(tech.status).toBe(201);
    const techBody = (await tech.json()) as { technology: Tech; groupVersion: number };
    expect(techBody.technology).toMatchObject({ name: "Next.js", version: 1, position: 0 });
    expect(techBody.groupVersion).toBe(2);

    const list = await admin();
    expect(list.groups.map((g) => [g.name, g.technologies.map((t) => t.name)])).toEqual([
      ["Frontend", ["Next.js"]],
      ["Backend & data", []],
    ]);
    expect([list.groupsVersion, list.settingsVersion]).toEqual([2, 0]);

    const one = await call("GET", `/admin/tech-stack/technologies/${techBody.technology.id}`);
    expect(one.status).toBe(200);
    expect(await one.json()).toMatchObject({ name: "Next.js", groupId: frontend.id });

    const moved = await call("PUT", `/admin/tech-stack/technologies/${techBody.technology.id}`, {
      technology: input(backend.id, { name: "Node.js" }),
      version: 1,
    });
    expect(moved.status).toBe(200);
    expect(await moved.json()).toMatchObject({
      technology: { name: "Node.js", groupId: backend.id, version: 2 },
      groupVersions: { [frontend.id]: 3, [backend.id]: 2 },
    });

    const renamed = await call("PUT", `/admin/tech-stack/groups/${backend.id}`, {
      group: { name: "Backend" },
      version: 2,
    });
    expect(renamed.status).toBe(200);
    expect(((await renamed.json()) as { group: Group }).group).toMatchObject({
      name: "Backend",
      version: 3,
    });

    const removed = await call(
      "DELETE",
      `/admin/tech-stack/technologies/${techBody.technology.id}`,
      {
        version: 2,
      },
    );
    expect(removed.status).toBe(200);
    // The bumped group version, so the group's next reorder does not answer 409.
    expect(await removed.json()).toEqual({ ok: true, groupId: backend.id, version: 4 });

    const dropped = await call("DELETE", `/admin/tech-stack/groups/${backend.id}`, { version: 4 });
    expect(dropped.status).toBe(200);
    expect(await dropped.json()).toEqual({ ok: true, version: 3 });
    expect((await admin()).groupsVersion).toBe(3);

    const settings = await call("PUT", "/admin/tech-stack/settings", {
      settings: { ...DISPLAY, autoScroll: true, scrollSpeed: "medium" },
      version: 0,
    });
    expect(settings.status).toBe(200);
    expect(await settings.json()).toEqual({
      settings: { ...DISPLAY, autoScroll: true, scrollSpeed: "medium" },
      settingsVersion: 1,
    });
  });

  it("[TEC-020] a session that has not passed the second factor answers 401 on every admin route", async () => {
    const frontend = await group("Frontend");
    const tech = await create(frontend.id);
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
    const g = frontend.id;
    const t = tech.id;
    for (const [method, path, body] of [
      ["GET", "/admin/tech-stack"],
      ["POST", "/admin/tech-stack/groups", { name: "Tools" }],
      ["PUT", "/admin/tech-stack/groups/order", { ids: [g], version: 1 }],
      ["PUT", `/admin/tech-stack/groups/${g}`, { group: { name: "X" }, version: 2 }],
      ["DELETE", `/admin/tech-stack/groups/${g}`, { version: 2 }],
      ["PUT", `/admin/tech-stack/groups/${g}/order`, { ids: [t], version: 2 }],
      ["POST", "/admin/tech-stack/technologies", input(g)],
      ["GET", `/admin/tech-stack/technologies/${t}`],
      ["PUT", `/admin/tech-stack/technologies/${t}`, { technology: input(g), version: 1 }],
      ["DELETE", `/admin/tech-stack/technologies/${t}`, { version: 1 }],
      ["PUT", "/admin/tech-stack/settings", { settings: DISPLAY, version: 0 }],
      ["POST", "/admin/tech-stack/media/process", { kind: "logo", key: "x" }],
    ] as const) {
      const res = await call(method, path, body, pending);
      expect(res.status, `${method} ${path}`).toBe(401);
      expect(await errorCode(res)).toBe("unauthorized");
    }
    // Nothing was written by the refused calls.
    const state = await admin();
    expect(state.groups.map((x) => [x.name, x.version, x.technologies.length])).toEqual([
      ["Frontend", 2, 1],
    ]);
    expect(state.settingsVersion).toBe(0);
  });

  it("[TEC-020] unknown ids answer 404 not_found on every id route", async () => {
    const frontend = await group("Frontend");
    for (const [method, path, body] of [
      ["PUT", `/admin/tech-stack/groups/${UNKNOWN_ID}`, { group: { name: "X" }, version: 1 }],
      ["DELETE", `/admin/tech-stack/groups/${UNKNOWN_ID}`, { version: 1 }],
      ["PUT", `/admin/tech-stack/groups/${UNKNOWN_ID}/order`, { ids: [], version: 1 }],
      ["POST", "/admin/tech-stack/technologies", input(UNKNOWN_ID)],
      ["GET", `/admin/tech-stack/technologies/${UNKNOWN_ID}`],
      [
        "PUT",
        `/admin/tech-stack/technologies/${UNKNOWN_ID}`,
        { technology: input(frontend.id), version: 1 },
      ],
      ["DELETE", `/admin/tech-stack/technologies/${UNKNOWN_ID}`, { version: 1 }],
    ] as const) {
      const res = await call(method, path, body);
      expect(res.status, `${method} ${path}`).toBe(404);
      expect(await errorCode(res)).toBe("not_found");
    }
  });

  it("[TEC-020] a cross-origin write answers 403 and changes nothing", async () => {
    const frontend = await group("Frontend");
    const res = await call(
      "PUT",
      `/admin/tech-stack/groups/${frontend.id}`,
      { group: { name: "Forged" }, version: 1 },
      { ...headers, Origin: "https://evil.example" },
    );
    expect(res.status).toBe(403);
    expect((await admin()).groups[0]).toMatchObject({ name: "Frontend", version: 1 });
  });

  it("[TEC-020] a stale version answers 409 version_conflict on every write and changes nothing", async () => {
    const frontend = await group("Frontend");
    const a = await create(frontend.id, { name: "A" });
    const b = await create(frontend.id, { name: "B" });
    const saved = await call("PUT", `/admin/tech-stack/technologies/${a.id}`, {
      technology: input(frontend.id, { name: "A2" }),
      version: 1,
    });
    expect(saved.status).toBe(200);
    const settled = await call("PUT", "/admin/tech-stack/settings", {
      settings: DISPLAY,
      version: 0,
    });
    expect(settled.status).toBe(200);
    const before = await admin();
    revalidatedTags.length = 0;
    const stale = frontend.version; // 1: two creates have moved it to 3
    for (const [method, path, body] of [
      [
        "PUT",
        `/admin/tech-stack/technologies/${a.id}`,
        { technology: input(frontend.id), version: 1 },
      ],
      ["DELETE", `/admin/tech-stack/technologies/${a.id}`, { version: 1 }],
      ["PUT", `/admin/tech-stack/groups/${frontend.id}`, { group: { name: "X" }, version: stale }],
      ["DELETE", `/admin/tech-stack/groups/${frontend.id}`, { version: stale }],
      [
        "PUT",
        `/admin/tech-stack/groups/${frontend.id}/order`,
        { ids: [b.id, a.id], version: stale },
      ],
      [
        "PUT",
        "/admin/tech-stack/groups/order",
        { ids: [frontend.id], version: before.groupsVersion - 1 },
      ],
      [
        "PUT",
        "/admin/tech-stack/settings",
        { settings: { ...DISPLAY, autoScroll: true }, version: 0 },
      ],
    ] as const) {
      const res = await call(method, path, body);
      expect(res.status, `${method} ${path}`).toBe(409);
      expect(await errorCode(res), `${method} ${path}`).toBe("version_conflict");
    }
    expect(await admin()).toEqual(before);
    expect(revalidatedTags).toEqual([]);
  });

  it("[TEC-009] both order routes answer 409 order_mismatch for a missing, extra, repeated or foreign id and change nothing", async () => {
    const frontend = await group("Frontend");
    const backend = await group("Backend & data");
    const a = await create(frontend.id, { name: "A" });
    const b = await create(frontend.id, { name: "B" });
    const foreign = await create(backend.id, { name: "Foreign" });
    const before = await admin();
    const fv = before.groups[0]!.version;
    const gv = before.groupsVersion;
    revalidatedTags.length = 0;
    for (const [path, ids, version] of [
      [`/admin/tech-stack/groups/${frontend.id}/order`, [a.id], fv],
      [`/admin/tech-stack/groups/${frontend.id}/order`, [a.id, b.id, UNKNOWN_ID], fv],
      [`/admin/tech-stack/groups/${frontend.id}/order`, [a.id, a.id], fv],
      [`/admin/tech-stack/groups/${frontend.id}/order`, [a.id, foreign.id], fv],
      ["/admin/tech-stack/groups/order", [frontend.id], gv],
      ["/admin/tech-stack/groups/order", [frontend.id, backend.id, UNKNOWN_ID], gv],
      ["/admin/tech-stack/groups/order", [backend.id, backend.id], gv],
      ["/admin/tech-stack/groups/order", [frontend.id, a.id], gv],
    ] as const) {
      const res = await call("PUT", path, { ids, version });
      expect(res.status, `${path} ${ids.length}`).toBe(409);
      expect(await errorCode(res)).toBe("order_mismatch");
    }
    expect(await admin()).toEqual(before);
    expect(revalidatedTags).toEqual([]);

    const items = await call("PUT", `/admin/tech-stack/groups/${frontend.id}/order`, {
      ids: [b.id, a.id],
      version: fv,
    });
    expect(await items.json()).toEqual({ groupVersion: fv + 1 });
    const groups = await call("PUT", "/admin/tech-stack/groups/order", {
      ids: [backend.id, frontend.id],
      version: gv,
    });
    expect(await groups.json()).toEqual({ groupsVersion: gv + 1 });
    expect(revalidatedTags).toEqual(["tech-stack", "tech-stack"]);
    const after = await admin();
    expect(after.groups.map((g) => [g.name, g.technologies.map((t) => t.name)])).toEqual([
      ["Backend & data", ["Foreign"]],
      ["Frontend", ["B", "A"]],
    ]);
  });

  it("[TEC-020] a group name another group holds answers 409 name_taken with the field path name", async () => {
    await group("Données");
    const tools = await group("Tools");
    for (const [method, path, body] of [
      ["POST", "/admin/tech-stack/groups", { name: " DONNÉES " }],
      ["PUT", `/admin/tech-stack/groups/${tools.id}`, { group: { name: "données" }, version: 1 }],
    ] as const) {
      const res = await call(method, path, body);
      expect(res.status, method).toBe(409);
      expect(await res.json()).toMatchObject({
        error: { code: "name_taken", issues: [{ path: ["name"] }] },
      });
    }
  });

  it("[TEC-021] the public API serves the visible stack with display monograms and logo URLs, no ids or keys", async () => {
    await seed(db);
    await db.update(siteSettings).set({ storagePublicBaseUrl: MEDIA });
    const frontend = await group("Frontend");
    const created = await create(frontend.id, { name: "React", logoKey: LOGO });
    await create(frontend.id, { name: "Tailwind CSS" });
    await create(frontend.id, { name: "REST APIs", monogram: "{ }" });
    const res = await call("GET", "/tech-stack");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe(
      "public, s-maxage=60, stale-while-revalidate=300",
    );
    const raw = await res.text();
    expect(JSON.parse(raw)).toEqual({
      groups: [
        {
          name: "Frontend",
          items: [
            {
              name: "React",
              monogram: "R",
              logo: {
                url: `${MEDIA}/${LOGO_BASE}-w128.webp`,
                url2x: `${MEDIA}/${LOGO_BASE}-w256.webp`,
              },
            },
            { name: "Tailwind CSS", monogram: "TC", logo: null },
            { name: "REST APIs", monogram: "{ }", logo: null },
          ],
        },
      ],
      display: DISPLAY,
    });
    for (const forbidden of [
      created.id,
      frontend.id,
      "version",
      "updatedAt",
      "position",
      "logoKey",
      '"id"',
    ]) {
      expect(raw).not.toContain(forbidden);
    }
    // The logo appears only as its public URLs, never as a bare upload key.
    expect(raw.split(LOGO_BASE).length - 1).toBe(raw.split(`${MEDIA}/${LOGO_BASE}`).length - 1);
  });

  it("[TEC-008] the public API leaves out a hidden technology and a group whose technologies are all hidden", async () => {
    const frontend = await group("Frontend");
    const secret = await group("Secret group");
    await create(frontend.id, { name: "Shown tool" });
    await create(frontend.id, { name: "Hidden tool", visible: false });
    await create(secret.id, { name: "Also hidden", visible: false });
    const raw = await (await call("GET", "/tech-stack")).text();
    expect(JSON.parse(raw).groups).toEqual([
      { name: "Frontend", items: [{ name: "Shown tool", monogram: "ST", logo: null }] },
    ]);
    for (const hidden of ["Hidden tool", "Secret group", "Also hidden"])
      expect(raw).not.toContain(hidden);
  });

  it("[TEC-076] the default hooks give the Sections row and the nav count from the database, hidden technologies left out", async () => {
    const frontend = await group("Frontend");
    await create(frontend.id, { name: "Next.js" });
    await create(frontend.id, { name: "React", logoKey: LOGO });
    await create(frontend.id, { name: "Hidden", visible: false });
    expect((await readSectionSummaries()).stack).toEqual({
      text: "2 tools · 1 missing logo",
      tone: "error",
    });
    expect((await readAdminNavCounts())["/admin/stack"]).toEqual({
      count: 2,
      summary: "1 logo missing",
      tone: "error",
    });
  });

  it("[TEC-015] a save through the API that removes the logo revalidates and deletes the old objects", async () => {
    for (const width of [128, 256])
      await storage.put(`${LOGO_BASE}-w${width}.webp`, new Uint8Array([1]), "image/webp");
    const frontend = await group("Frontend");
    const created = await create(frontend.id, { logoKey: LOGO });
    revalidatedTags.length = 0;
    const res = await call("PUT", `/admin/tech-stack/technologies/${created.id}`, {
      technology: input(frontend.id, { logoKey: null }),
      version: 1,
    });
    expect(res.status).toBe(200);
    expect(revalidatedTags).toContain("tech-stack");
    expect(storage.objects.size).toBe(0);
  });

  it("[TEC-012] POST /media/process turns an uploaded logo into the -w128 and -w256 variants", async () => {
    const key = "uploads/2026/00000000-0000-4000-8000-000000000101.png";
    await storage.put(key, await png(300, 200), "image/png");
    const res = await call("POST", "/admin/tech-stack/media/process", { kind: "logo", key });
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

  it("[TEC-012] the process route refuses a non-raster key with 400 and an object that is not an image with invalid_media", async () => {
    const svg = "uploads/2026/00000000-0000-4000-8000-000000000113.svg";
    await storage.put(
      svg,
      new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'),
      "image/svg+xml",
    );
    const refused = await call("POST", "/admin/tech-stack/media/process", {
      kind: "logo",
      key: svg,
    });
    expect(refused.status).toBe(400);
    expect(await errorCode(refused)).toBe("validation_failed");
    expect(processed).toEqual([]);
    expect(storage.objects.has(svg)).toBe(true);

    const spoofed = "uploads/2026/00000000-0000-4000-8000-000000000104.png";
    await storage.put(
      spoofed,
      new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'),
      "image/png",
    );
    const res = await call("POST", "/admin/tech-stack/media/process", {
      kind: "logo",
      key: spoofed,
    });
    expect(res.status).toBe(400);
    expect(await errorCode(res)).toBe("invalid_media");
    expect(storage.objects.has(spoofed)).toBe(false);
  });

  it("[TEC-014] process and presign answer 409 storage_not_configured without spending a budget", async () => {
    storageConfigured = false;
    const realLimits = createApp({
      auth: () => auth,
      settings: { db: () => db },
      storage: {
        getStorage: async () => {
          throw new StorageNotConfiguredError();
        },
      },
      techStack: {
        db: () => db,
        getStorage: async () => {
          throw new StorageNotConfiguredError();
        },
      },
    });
    const process = await realLimits.request(`${BASE}/api/admin/tech-stack/media/process`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        kind: "logo",
        key: "uploads/2026/00000000-0000-4000-8000-000000000105.png",
      }),
    });
    expect(process.status).toBe(409);
    expect(await errorCode(process)).toBe("storage_not_configured");
    const presign = await realLimits.request(`${BASE}/api/admin/storage/presign`, {
      method: "POST",
      headers,
      body: JSON.stringify({ contentType: "image/png", size: 1000 }),
    });
    expect(presign.status).toBe(409);
    expect(await errorCode(presign)).toBe("storage_not_configured");
    const rows = await db.select().from(rateLimitTable);
    expect(rows.filter((r) => r.key === ownerId)).toEqual([]);
  });

  it("[TEC-014] the process route spends the real mediaProcess bucket and answers 429 with Retry-After once it is spent", async () => {
    const realLimits = createApp({
      auth: () => auth,
      settings: { db: () => db },
      techStack: { db: () => db, getStorage: async () => storage },
    });
    const process = (key: string) =>
      realLimits.request(`${BASE}/api/admin/tech-stack/media/process`, {
        method: "POST",
        headers,
        body: JSON.stringify({ kind: "logo", key }),
      });
    const key = "uploads/2026/00000000-0000-4000-8000-000000000107.png";
    await storage.put(key, await png(300, 300), "image/png");
    expect((await process(key)).status).toBe(200);
    const rows = await db.select().from(rateLimitTable);
    expect(rows.find((r) => r.name === "media-process" && r.key === ownerId)?.count).toBe(1);
    expect(rows.find((r) => r.name === "upload" && r.key === ownerId)).toBeUndefined();
    // Spend the rest of the shared 30-per-hour budget, then one more call is refused.
    const { sql } = await import("drizzle-orm");
    await db.execute(
      sql`update rate_limit set count = 30 where name = 'media-process' and key = ${ownerId}`,
    );
    const refused = await process("uploads/2026/00000000-0000-4000-8000-000000000108.png");
    expect(refused.status).toBe(429);
    expect(await errorCode(refused)).toBe("rate_limited");
    const retryAfter = Number(refused.headers.get("retry-after"));
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(3600);
  });
});
