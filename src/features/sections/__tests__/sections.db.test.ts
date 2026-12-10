import { randomBytes } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createAuth } from "@/features/auth";
import { cookiesFrom, createTestOwner, totp } from "@/features/auth/testing";
import { createApp } from "@/server/app";
import { createDb } from "@/server/db/client";
import { homepageLayout } from "@/server/db/schema";
import { HOMEPAGE_LAYOUT_DEFAULTS, seed } from "@/server/db/seed";
import { resetTestDb } from "@/server/db/test-helpers";
import { testDbNotReadyReason } from "@/server/db/test-ready";

const revalidateTag = vi.fn();
vi.mock("next/cache", () => ({
  cacheTag: vi.fn(),
  cacheLife: vi.fn(),
  revalidateTag: (...args: unknown[]) => revalidateTag(...args),
}));

const testUrl = process.env.TEST_DATABASE_URL;

async function notReadyReason(): Promise<string | undefined> {
  const base = await testDbNotReadyReason(testUrl);
  if (base) return base;
  const probe = new Pool({ connectionString: testUrl, max: 1, connectionTimeoutMillis: 5000 });
  try {
    await probe.query("select 1 from homepage_layout limit 1");
    return undefined;
  } catch {
    return "the homepage_layout table is missing (migration not applied)";
  } finally {
    await probe.end().catch(() => {});
  }
}

const notReady = await notReadyReason();
if (notReady) {
  const message = `Integration tests need a prepared test branch: ${notReady}. Run \`pnpm db:migrate:test\`.`;
  if (process.env.CI) {
    it("[SEC-003] the test database has homepage_layout in CI", () => {
      throw new Error(message);
    });
  } else {
    console.warn(`[skipped] ${message}`);
  }
}

const ORIGIN = "http://localhost:3000";

describe.skipIf(Boolean(notReady))("homepage layout on the test database", { timeout: 30_000 }, () => {
  const { db, pool } = createDb(testUrl as string);
  const auth = createAuth({
    db,
    secret: randomBytes(32).toString("hex"),
    baseURL: ORIGIN,
    trustedOrigins: [ORIGIN],
    production: false,
  });
  const app = createApp({ auth: () => auth, sections: { db: () => db } });

  beforeEach(async () => {
    revalidateTag.mockReset();
    await resetTestDb();
  });

  afterAll(async () => {
    await pool.end();
  });

  async function ownerCookie() {
    const owner = await createTestOwner(auth);
    const ip = `10.92.${randomBytes(1)[0]! % 250}.${randomBytes(1)[0]! % 250}`;
    const c = await app.request("/api/auth/sign-in/email", {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN, "x-forwarded-for": ip },
      body: JSON.stringify({ email: owner.email, password: owner.password }),
    });
    const v = await app.request("/api/auth/two-factor/verify-totp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: ORIGIN,
        "x-forwarded-for": ip,
        cookie: cookiesFrom(c),
      },
      body: JSON.stringify({ code: totp(owner.secret) }),
    });
    return cookiesFrom(v, cookiesFrom(c));
  }

  it("[SEC-003] missing row returns default desktop layout order with version 0 and seed inserts idempotently", async () => {
    const cookie = await ownerCookie();
    const res = await app.request("/api/admin/sections", { headers: { cookie } });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      sections: HOMEPAGE_LAYOUT_DEFAULTS,
      version: 0,
      updatedAt: null,
    });

    await seed(db);
    await seed(db);
    const rows = await db.select().from(homepageLayout);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.sections).toEqual(HOMEPAGE_LAYOUT_DEFAULTS);
    expect(rows[0]!.version).toBe(1);
  });

  it("[SEC-035] [SEC-036] [SEC-037] [SEC-039] PUT persists order + visibility, bumps version, rejects stale conflicts & invalid layouts", async () => {
    const cookie = await ownerCookie();
    const headers = { "content-type": "application/json", origin: ORIGIN, cookie };

    const reordered = [
      { type: "projects", visible: true },
      { type: "experience", visible: true },
      { type: "github", visible: false },
      { type: "stack", visible: true },
      { type: "education", visible: false },
      { type: "blog", visible: true },
      { type: "testimonials", visible: false },
      { type: "contact", visible: false },
    ] as const;

    const firstPut = await app.request("/api/admin/sections", {
      method: "PUT",
      headers,
      body: JSON.stringify({ sections: reordered, version: 0 }),
    });
    expect(firstPut.status).toBe(200);
    const saved = await firstPut.json();
    expect(saved.version).toBe(1);
    expect(saved.sections).toEqual(reordered);

    // Invalid layout -> 400 validation_failed, nothing written.
    const invalidPut = await app.request("/api/admin/sections", {
      method: "PUT",
      headers,
      body: JSON.stringify({ sections: reordered.slice(0, reordered.length - 1), version: 1 }),
    });
    expect(invalidPut.status).toBe(400);
    expect((await invalidPut.json()).error.code).toBe("validation_failed");

    // Stale version -> 409 version_conflict, existing layout intact.
    const stalePut = await app.request("/api/admin/sections", {
      method: "PUT",
      headers,
      body: JSON.stringify({ sections: HOMEPAGE_LAYOUT_DEFAULTS, version: 0 }),
    });
    expect(stalePut.status).toBe(409);
    expect((await stalePut.json()).error.code).toBe("version_conflict");

    // Parallel updates with matching version: exactly one succeeds (200), one conflicts (409).
    const [a, b] = await Promise.all([
      app.request("/api/admin/sections", {
        method: "PUT",
        headers,
        body: JSON.stringify({ sections: HOMEPAGE_LAYOUT_DEFAULTS, version: 1 }),
      }),
      app.request("/api/admin/sections", {
        method: "PUT",
        headers,
        body: JSON.stringify({ sections: reordered, version: 1 }),
      }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
  });

  it("[TST-026] a stored six-type layout reads testimonials and contact appended visible, and saves them back", async () => {
    const cookie = await ownerCookie();
    const stored = [
      { type: "blog", visible: false },
      { type: "experience", visible: true },
      { type: "github", visible: true },
      { type: "projects", visible: true, title: "Work" },
      { type: "stack", visible: false },
      { type: "education", visible: true },
    ] as const;
    // Raw JSONB as every install written before the Testimonials slice holds it.
    await db
      .insert(homepageLayout)
      .values({ id: 1, sections: stored.map((s) => ({ ...s })), version: 3 });

    const res = await app.request("/api/admin/sections", { headers: { cookie } });
    expect(res.status).toBe(200);
    const read = await res.json();
    expect(read.version).toBe(3);
    expect(read.sections).toEqual([
      ...stored,
      { type: "testimonials", visible: true },
      { type: "contact", visible: true },
    ]);

    const put = await app.request("/api/admin/sections", {
      method: "PUT",
      headers: { "content-type": "application/json", origin: ORIGIN, cookie },
      body: JSON.stringify({ sections: read.sections, version: 3 }),
    });
    expect(put.status).toBe(200);
    const [row] = await db.select().from(homepageLayout);
    expect(row!.sections).toHaveLength(8);
    expect(row!.sections).toEqual(read.sections);
    expect(row!.version).toBe(4);
  });

  it("[SEC-004] a stored layout missing types reads them appended at the end, visible, in the default order", async () => {
    const cookie = await ownerCookie();
    // Lacks github, testimonials and contact; the default order (SEC-003) puts testimonials before github.
    const stored = [
      { type: "blog", visible: false },
      { type: "experience", visible: true },
      { type: "projects", visible: true, title: "Work" },
      { type: "stack", visible: false },
      { type: "education", visible: true },
    ] as const;
    await db
      .insert(homepageLayout)
      .values({ id: 1, sections: stored.map((s) => ({ ...s })), version: 2 });

    const res = await app.request("/api/admin/sections", { headers: { cookie } });
    expect(res.status).toBe(200);
    const read = await res.json();
    expect(read.version).toBe(2);
    expect(read.sections).toEqual([
      ...stored,
      { type: "testimonials", visible: true },
      { type: "github", visible: true },
      { type: "contact", visible: true },
    ]);
  });

  it("[MSG-041] a stored layout without contact reads it last and visible, and saves it back", async () => {
    const cookie = await ownerCookie();
    const stored = [
      { type: "blog", visible: false },
      { type: "experience", visible: true },
      { type: "github", visible: true },
      { type: "projects", visible: true, title: "Work" },
      { type: "stack", visible: false },
      { type: "education", visible: true },
    ] as const;
    // Raw JSONB as every install written before the Messages slice holds it.
    await db.insert(homepageLayout).values({ id: 1, sections: stored.map((s) => ({ ...s })), version: 3 });

    const res = await app.request("/api/admin/sections", { headers: { cookie } });
    expect(res.status).toBe(200);
    const read = await res.json();
    expect(read.version).toBe(3);
    expect(read.sections.at(-1)).toEqual({ type: "contact", visible: true });
    expect(read.sections.slice(0, stored.length)).toEqual(stored);

    const put = await app.request("/api/admin/sections", {
      method: "PUT",
      headers: { "content-type": "application/json", origin: ORIGIN, cookie },
      body: JSON.stringify({ sections: read.sections, version: 3 }),
    });
    expect(put.status).toBe(200);
    const [row] = await db.select().from(homepageLayout);
    expect(row!.sections).toEqual(read.sections);
    expect(row!.sections.at(-1)).toEqual({ type: "contact", visible: true });
    expect(row!.version).toBe(4);
  });
});
