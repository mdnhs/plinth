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
import type { TestimonialInput } from "../schemas/testimonials";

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
    await probe.query("select 1 from testimonials limit 1");
    await probe.query("select 1 from testimonials_order limit 1");
    return undefined;
  } catch {
    return "testimonials tables missing (run `pnpm db:migrate:test`)";
  } finally {
    await probe.end().catch(() => {});
  }
}

const notReady = await notReadyReason();
if (notReady) {
  const message = `Integration tests need a prepared test branch: ${notReady}`;
  if (process.env.CI) {
    it("[TST-020] the test database is prepared in CI", () => {
      throw new Error(message);
    });
  } else {
    console.warn(`[skipped] ${message}`);
  }
}

const { getDb } = await import("@/server/db/client");
// The app imports every feature, so the default Testimonials hooks (summary, nav count, Overview) are registered.
const { createApp } = await import("@/server/app");
const { seed } = await import("@/server/db/seed");
const { siteSettings, rateLimit: rateLimitTable } = await import("@/server/db/schema");
const { readSectionSummaries } = await import("@/features/sections");
const { readAdminNavCounts } = await import("@/features/admin-shell");

const BASE = "http://localhost:3000";
const UNKNOWN_ID = "00000000-0000-4000-8000-00000000ffff";
const MEDIA = "https://media.example";
const PHOTO_BASE = "uploads/2026/00000000-0000-4000-8000-0000000000e1";
const PHOTO = `${PHOTO_BASE}-w256.webp`;

function input(overrides: Partial<TestimonialInput> = {}): TestimonialInput {
  return {
    quote: "Reliable, clear in code review, and quick to pick up new tools.",
    authorName: "Pablo Ortiz",
    authorRole: "Product Owner",
    company: "Basketly",
    initials: "",
    avatarKey: null,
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

type Created = {
  testimonial: { id: string; version: number; authorName: string };
  orderVersion: number;
};
type ErrorBody = { error: { code: string } };
const errorCode = async (res: Response) => ((await res.json()) as ErrorBody).error.code;

describe.skipIf(Boolean(notReady))("testimonials API routes", { timeout: 60_000 }, () => {
  const db = getDb();
  const auth = createAuth({
    db,
    secret: randomBytes(32).toString("hex"),
    baseURL: BASE,
    trustedOrigins: [BASE],
    production: false,
  });
  const storage = createFakeStorage();
  const processed: string[] = [];

  // The public route keeps its default read (the cached `getVisibleTestimonials`, on the test database here).
  const app = createApp({
    auth: () => auth,
    settings: { db: () => db },
    testimonials: {
      db: () => db,
      getStorage: async () => storage,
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
  const adminList = async () =>
    (await (await call("GET", "/admin/testimonials")).json()) as {
      items: { id: string; authorName: string; version: number }[];
      orderVersion: number;
    };

  async function create(overrides: Partial<TestimonialInput> = {}): Promise<Created> {
    const res = await call("POST", "/admin/testimonials", input(overrides));
    expect(res.status).toBe(201);
    return (await res.json()) as Created;
  }

  beforeEach(async () => {
    await resetTestDb();
    revalidatedTags.length = 0;
    processed.length = 0;
    storage.objects.clear();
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

  it("[TST-020] the owner creates, lists, reads, saves, reorders and deletes; answers carry the bumped versions", async () => {
    const first = await create({ authorName: "Hana Sato" });
    expect(first.testimonial).toMatchObject({ authorName: "Hana Sato", version: 1 });
    expect(first.orderVersion).toBe(1);
    const second = await create();
    expect(second.orderVersion).toBe(2);

    const list = await call("GET", "/admin/testimonials");
    expect(list.status).toBe(200);
    const body = (await list.json()) as {
      items: { id: string }[];
      orderVersion: number;
      storageConfigured: boolean;
    };
    // Create puts the new testimonial first (TST-003).
    expect(body.items.map((i) => i.id)).toEqual([second.testimonial.id, first.testimonial.id]);
    expect(body.orderVersion).toBe(2);

    const one = await call("GET", `/admin/testimonials/${first.testimonial.id}`);
    expect(one.status).toBe(200);
    expect(await one.json()).toMatchObject({ authorName: "Hana Sato", company: "Basketly" });

    const saved = await call("PUT", `/admin/testimonials/${first.testimonial.id}`, {
      version: 1,
      testimonial: input({ authorName: "Hana Sato", company: "Halcyon" }),
    });
    expect(saved.status).toBe(200);
    expect(((await saved.json()) as { testimonial: unknown }).testimonial).toMatchObject({
      company: "Halcyon",
      version: 2,
    });

    const reordered = await call("PUT", "/admin/testimonials/order", {
      ids: [first.testimonial.id, second.testimonial.id],
      version: 2,
    });
    expect(reordered.status).toBe(200);
    expect(await reordered.json()).toEqual({ orderVersion: 3 });
    expect((await adminList()).items.map((i) => i.id)).toEqual([
      first.testimonial.id,
      second.testimonial.id,
    ]);

    const deleted = await call("DELETE", `/admin/testimonials/${first.testimonial.id}`, {
      version: 2,
    });
    expect(deleted.status).toBe(200);
    // The bumped order version, so the list's next reorder does not answer 409.
    expect(await deleted.json()).toEqual({ ok: true, orderVersion: 4 });
    expect((await call("GET", `/admin/testimonials/${first.testimonial.id}`)).status).toBe(404);
    const next = await call("PUT", "/admin/testimonials/order", {
      ids: [second.testimonial.id],
      version: 4,
    });
    expect(next.status).toBe(200);
  });

  it("[TST-020] a session that has not passed the second factor answers 401 on every admin route", async () => {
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
    const id = created.testimonial.id;
    for (const [method, path, body] of [
      ["GET", "/admin/testimonials"],
      ["POST", "/admin/testimonials", input()],
      ["PUT", "/admin/testimonials/order", { ids: [id], version: 1 }],
      ["POST", "/admin/testimonials/media/process", { kind: "avatar", key: "x" }],
      ["GET", `/admin/testimonials/${id}`],
      ["PUT", `/admin/testimonials/${id}`, { version: 1, testimonial: input() }],
      ["DELETE", `/admin/testimonials/${id}`, { version: 1 }],
    ] as const) {
      const res = await call(method, path, body, pending);
      expect(res.status, `${method} ${path}`).toBe(401);
      expect(await errorCode(res)).toBe("unauthorized");
    }
    // Nothing was written by the refused calls.
    const list = await adminList();
    expect(list.items).toHaveLength(1);
    expect(list.items[0]!.version).toBe(1);
    expect(list.orderVersion).toBe(1);
  });

  it("[TST-020] unknown ids answer 404 not_found on every id route", async () => {
    for (const [method, path, body] of [
      ["GET", `/admin/testimonials/${UNKNOWN_ID}`],
      ["PUT", `/admin/testimonials/${UNKNOWN_ID}`, { version: 1, testimonial: input() }],
      ["DELETE", `/admin/testimonials/${UNKNOWN_ID}`, { version: 1 }],
    ] as const) {
      const res = await call(method, path, body);
      expect(res.status, `${method} ${path}`).toBe(404);
      expect(await errorCode(res)).toBe("not_found");
    }
  });

  it("[TST-020] a cross-origin write answers 403 and changes nothing", async () => {
    const created = await create();
    const evil = { ...headers, Origin: "https://evil.example" };
    const id = created.testimonial.id;
    for (const [method, path, body] of [
      ["POST", "/admin/testimonials", input({ authorName: "Forged" })],
      ["PUT", `/admin/testimonials/${id}`, { version: 1, testimonial: input({ quote: "Forged" }) }],
      ["PUT", "/admin/testimonials/order", { ids: [id], version: 1 }],
      ["DELETE", `/admin/testimonials/${id}`, { version: 1 }],
    ] as const) {
      const res = await call(method, path, body, evil);
      expect(res.status, `${method} ${path}`).toBe(403);
    }
    const list = await adminList();
    expect(list.items.map((i) => [i.authorName, i.version])).toEqual([["Pablo Ortiz", 1]]);
    expect(list.orderVersion).toBe(1);
  });

  it("[TST-020] a stale version answers 409 version_conflict on every write and changes nothing", async () => {
    const created = await create();
    const id = created.testimonial.id;
    const first = await call("PUT", `/admin/testimonials/${id}`, {
      version: 1,
      testimonial: input({ quote: "First" }),
    });
    expect(first.status).toBe(200);
    revalidatedTags.length = 0;
    for (const [method, path, body] of [
      ["PUT", `/admin/testimonials/${id}`, { version: 1, testimonial: input({ quote: "Second" }) }],
      ["DELETE", `/admin/testimonials/${id}`, { version: 1 }],
      ["PUT", "/admin/testimonials/order", { ids: [id], version: 0 }],
    ] as const) {
      const res = await call(method, path, body);
      expect(res.status, `${method} ${path}`).toBe(409);
      expect(await errorCode(res)).toBe("version_conflict");
    }
    const state = await (await call("GET", `/admin/testimonials/${id}`)).json();
    expect(state).toMatchObject({ quote: "First", version: 2 });
    expect((await adminList()).orderVersion).toBe(1);
    expect(revalidatedTags).toEqual([]);
  });

  it("[TST-020] a reorder whose ids are not the current set exactly once answers 409 order_mismatch and changes nothing", async () => {
    const a = await create({ authorName: "A" });
    const b = await create({ authorName: "B" });
    const before = await adminList();
    revalidatedTags.length = 0;
    for (const ids of [
      [a.testimonial.id],
      [a.testimonial.id, b.testimonial.id, UNKNOWN_ID],
      [a.testimonial.id, a.testimonial.id],
      [a.testimonial.id, UNKNOWN_ID],
    ]) {
      const res = await call("PUT", "/admin/testimonials/order", {
        ids,
        version: before.orderVersion,
      });
      expect(res.status, JSON.stringify(ids)).toBe(409);
      expect(await errorCode(res)).toBe("order_mismatch");
    }
    const after = await adminList();
    expect(after.items.map((i) => i.id)).toEqual(before.items.map((i) => i.id));
    expect(after.orderVersion).toBe(before.orderVersion);
    expect(revalidatedTags).toEqual([]);
  });

  it("[TST-021] the public API serves the visible testimonials with display initials and photo URLs, no ids or keys", async () => {
    await seed(db);
    await db.update(siteSettings).set({ storagePublicBaseUrl: MEDIA });
    const withPhoto = await create({ avatarKey: PHOTO, authorRole: "", initials: "po" });
    await create({ authorName: "Hana Sato", company: "Halcyon", authorRole: "Engineering Lead" });
    const res = await call("GET", "/testimonials");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe(
      "public, s-maxage=60, stale-while-revalidate=300",
    );
    const raw = await res.text();
    expect(JSON.parse(raw)).toEqual({
      items: [
        {
          quote: "Reliable, clear in code review, and quick to pick up new tools.",
          name: "Hana Sato",
          role: "Engineering Lead",
          company: "Halcyon",
          roleLine: "Engineering Lead · Halcyon",
          initials: "HS",
          avatar: null,
        },
        {
          quote: "Reliable, clear in code review, and quick to pick up new tools.",
          name: "Pablo Ortiz",
          role: "",
          company: "Basketly",
          roleLine: "Basketly",
          // The override, as typed (TST-009).
          initials: "po",
          avatar: {
            url: `${MEDIA}/${PHOTO_BASE}-w128.webp`,
            url2x: `${MEDIA}/${PHOTO_BASE}-w256.webp`,
          },
        },
      ],
    });
    expect(raw).not.toContain(withPhoto.testimonial.id);
    expect(raw).not.toContain("version");
    expect(raw).not.toContain("updatedAt");
    expect(raw).not.toContain("position");
    // The photo appears only as its public URLs, never as a bare upload key.
    expect(raw.split(PHOTO_BASE).length - 1).toBe(raw.split(`${MEDIA}/${PHOTO_BASE}`).length - 1);
  });

  it("[TST-021] the public API leaves out a hidden testimonial", async () => {
    await create({ authorName: "Shown Person" });
    await create({ authorName: "Hidden Person", quote: "Never public.", visible: false });
    const raw = await (await call("GET", "/testimonials")).text();
    expect((JSON.parse(raw) as { items: { name: string }[] }).items.map((i) => i.name)).toEqual([
      "Shown Person",
    ]);
    expect(raw).not.toContain("Hidden Person");
    expect(raw).not.toContain("Never public.");
  });

  it("[TST-008] hiding a testimonial through the API removes it from the public API answer", async () => {
    const shown = await create({ authorName: "Shown Person" });
    await create({ authorName: "Other Person" });
    const names = async () =>
      ((await (await call("GET", "/testimonials")).json()) as { items: { name: string }[] }).items
        .map((i) => i.name)
        .sort();
    expect(await names()).toEqual(["Other Person", "Shown Person"]);
    const hidden = await call("PUT", `/admin/testimonials/${shown.testimonial.id}`, {
      version: 1,
      testimonial: input({ authorName: "Shown Person", visible: false }),
    });
    expect(hidden.status).toBe(200);
    expect(revalidatedTags).toContain("testimonials");
    expect(await names()).toEqual(["Other Person"]);
  });

  it("[TST-076] the default hooks give the Sections row and the nav count from the database, hidden testimonials left out", async () => {
    const shown = await create({ authorName: "Shown Person" });
    await create({ authorName: "Other Person" });
    await create({ authorName: "Hidden Person", visible: false });
    expect((await readSectionSummaries()).testimonials).toEqual({ text: "2 quotes" });
    expect((await readAdminNavCounts())["/admin/testimonials"]).toEqual({
      count: 2,
      summary: "2 quotes",
    });
    await call("PUT", `/admin/testimonials/${shown.testimonial.id}`, {
      version: 1,
      testimonial: input({ authorName: "Shown Person", visible: false }),
    });
    expect((await readSectionSummaries()).testimonials).toEqual({ text: "1 quote" });
    expect((await readAdminNavCounts())["/admin/testimonials"]).toEqual({
      count: 1,
      summary: "1 quote",
    });
  });

  it("[TST-013] a save through the API that removes the photo revalidates and deletes the old objects", async () => {
    for (const width of [128, 256])
      await storage.put(`${PHOTO_BASE}-w${width}.webp`, new Uint8Array([1]), "image/webp");
    const created = await create({ avatarKey: PHOTO });
    revalidatedTags.length = 0;
    const res = await call("PUT", `/admin/testimonials/${created.testimonial.id}`, {
      version: 1,
      testimonial: input({ avatarKey: null }),
    });
    expect(res.status).toBe(200);
    expect(revalidatedTags).toContain("testimonials");
    expect(storage.objects.size).toBe(0);
  });

  it("[TST-010] POST /media/process turns an uploaded photo into the -w128 and -w256 squares", async () => {
    const key = "uploads/2026/00000000-0000-4000-8000-000000000101.jpg";
    const jpeg = await sharp({
      create: { width: 300, height: 200, channels: 3, background: { r: 200, g: 80, b: 40 } },
    })
      .jpeg()
      .toBuffer();
    await storage.put(key, new Uint8Array(jpeg), "image/jpeg");
    const res = await call("POST", "/admin/testimonials/media/process", { kind: "avatar", key });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      key: string;
      variants: { key: string; width: number; height: number }[];
    };
    expect(body.key).toMatch(/-w256\.webp$/);
    expect(body.variants.map((v) => [v.key.match(/-w\d+\.webp$/)?.[0], v.width, v.height])).toEqual(
      [
        ["-w128.webp", 128, 128],
        ["-w256.webp", 256, 256],
      ],
    );
    expect(storage.objects.has(key)).toBe(false);
    expect(processed).toEqual([ownerId]);
  });

  it("[TST-010] the process route refuses a non-raster key with 400 and a spoofed or too small image with invalid_media", async () => {
    const svg = "uploads/2026/00000000-0000-4000-8000-000000000113.svg";
    await storage.put(
      svg,
      new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'),
      "image/svg+xml",
    );
    const refused = await call("POST", "/admin/testimonials/media/process", {
      kind: "avatar",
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
    const res = await call("POST", "/admin/testimonials/media/process", {
      kind: "avatar",
      key: spoofed,
    });
    expect(res.status).toBe(400);
    expect(await errorCode(res)).toBe("invalid_media");
    expect(storage.objects.has(spoofed)).toBe(false);

    const small = "uploads/2026/00000000-0000-4000-8000-000000000105.png";
    await storage.put(small, await png(79, 200), "image/png");
    const tooSmall = await call("POST", "/admin/testimonials/media/process", {
      kind: "avatar",
      key: small,
    });
    expect(tooSmall.status).toBe(400);
    const tooSmallBody = (await tooSmall.json()) as { error: { code: string; message: string } };
    expect(tooSmallBody.error).toMatchObject({
      code: "invalid_media",
      message: "Photo must be at least 80 × 80 px.",
    });
    expect(storage.objects.has(small)).toBe(false);
  });

  it("[TST-012] process and presign answer 409 storage_not_configured without spending a budget", async () => {
    const unconfigured = async () => {
      throw new StorageNotConfiguredError();
    };
    // The real limiters: only an unconfigured driver keeps the budgets untouched.
    const realLimits = createApp({
      auth: () => auth,
      settings: { db: () => db },
      storage: { getStorage: unconfigured },
      testimonials: { db: () => db, getStorage: unconfigured },
    });
    const process = await realLimits.request(`${BASE}/api/admin/testimonials/media/process`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        kind: "avatar",
        key: "uploads/2026/00000000-0000-4000-8000-000000000106.png",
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

  it("[TST-012] the process route spends the real mediaProcess bucket and answers 429 with Retry-After once it is spent", async () => {
    const realLimits = createApp({
      auth: () => auth,
      settings: { db: () => db },
      testimonials: { db: () => db, getStorage: async () => storage },
    });
    const process = (key: string) =>
      realLimits.request(`${BASE}/api/admin/testimonials/media/process`, {
        method: "POST",
        headers,
        body: JSON.stringify({ kind: "avatar", key }),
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
