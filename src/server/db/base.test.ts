import path from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createDb, getDb } from "./client";
import { siteSettings } from "./schema";
import { seed } from "./seed";
import { Pool } from "pg";
import { assertSafeResetTarget, markTestDatabase, resetTestDb } from "./test-helpers";

const testUrl = process.env.TEST_DATABASE_URL;
const migrationsFolder = path.join(process.cwd(), "drizzle");

afterEach(() => vi.unstubAllEnvs());

// In CI a missing test database must fail the run instead of silently skipping it.
if (process.env.CI && !testUrl) {
  it("[PLT-011] TEST_DATABASE_URL is required in CI", () => {
    throw new Error("TEST_DATABASE_URL is missing but CI=true");
  });
}

async function rejection(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    const cause = (error as { cause?: { message?: string } }).cause;
    return `${(error as Error).message} ${cause?.message ?? ""}`;
  }
  throw new Error("expected the statement to be rejected");
}

describe.skipIf(!testUrl)("base schema on the test database", () => {
  const { db, pool } = createDb(testUrl as string);

  beforeAll(async () => {
    await migrate(db, { migrationsFolder });
    await markTestDatabase(testUrl as string);
    await resetTestDb();
  });
  afterAll(async () => {
    await resetTestDb();
    await pool.end();
  });

  it("[PLT-010] migrating and seeding twice leaves exactly one default settings row", async () => {
    await migrate(db, { migrationsFolder });
    await migrate(db, { migrationsFolder });
    await seed(db);
    await seed(db);
    const rows = await db.select().from(siteSettings);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: 1,
      mode: "system",
      accent: "green",
      title: "Plinth",
      description: "",
      version: 1,
    });
  });

  it("[PLT-010] the settings constraints reject a second row and invalid values", async () => {
    await seed(db);
    expect(await rejection(db.insert(siteSettings).values({ id: 2, title: "Other" }))).toContain(
      "site_settings_single_row",
    );
    expect(await rejection(db.update(siteSettings).set({ mode: "sepia" }))).toContain(
      "site_settings_mode_valid",
    );
    expect(await rejection(db.update(siteSettings).set({ accent: "pink" }))).toContain(
      "site_settings_accent_valid",
    );
    expect(await db.select().from(siteSettings)).toHaveLength(1);
  });

  it("[PLT-010] updated_at moves forward on every update", async () => {
    await seed(db);
    const [before] = await db.select().from(siteSettings);
    await new Promise((resolve) => setTimeout(resolve, 20));
    await db.update(siteSettings).set({ title: "Changed" });
    const [after] = await db.select().from(siteSettings);
    expect(after?.updatedAt.getTime()).toBeGreaterThan(before?.updatedAt.getTime() ?? Infinity);
  });

  it("[PLT-011] resetTestDb refuses a database without the test marker and leaves its data", async () => {
    await seed(db);
    const raw = new Pool({ connectionString: testUrl });
    try {
      await raw.query("delete from _plinth_env");
      await expect(resetTestDb()).rejects.toThrow(/marker/i);
      expect(await db.select().from(siteSettings)).toHaveLength(1);
    } finally {
      await raw.end();
      await markTestDatabase(testUrl as string);
    }
  });

  it("[PLT-011] resetTestDb empties the app tables", async () => {
    await seed(db);
    await resetTestDb();
    expect(await db.select().from(siteSettings)).toHaveLength(0);
  });
});

describe("test harness guards", () => {
  it("[PLT-011] resetTestDb refuses to run outside the test environment", async () => {
    vi.stubEnv("NODE_ENV", "production");
    await expect(resetTestDb()).rejects.toThrow(/test/i);
  });

  it("[PLT-011] the guard treats the pooled and direct host of one Neon endpoint as the same database", () => {
    const direct =
      "postgresql://u:p@ep-cool-1234.eu-central-1.aws.neon.tech/neondb?sslmode=require";
    const pooled = "postgresql://u:p@ep-cool-1234-pooler.eu-central-1.aws.neon.tech/neondb";
    const other = "postgresql://u:p@ep-test-9999.eu-central-1.aws.neon.tech/neondb";
    const base = { nodeEnv: "test", testUrl: direct };
    expect(() => assertSafeResetTarget({ ...base, productionUrls: [pooled] })).toThrow(
      /production/i,
    );
    expect(() => assertSafeResetTarget({ ...base, productionUrls: [undefined, direct] })).toThrow(
      /production/i,
    );
    expect(() =>
      assertSafeResetTarget({ ...base, testUrl: pooled, productionUrls: [direct] }),
    ).toThrow(/production/i);
    expect(() => assertSafeResetTarget({ ...base, productionUrls: [pooled, direct] })).toThrow();
    expect(() =>
      assertSafeResetTarget({ ...base, testUrl: other, productionUrls: [pooled, direct] }),
    ).not.toThrow();
  });

  it("[PLT-011] the guard fails closed when no production URL is known", () => {
    const testUrl = "postgresql://u:p@ep-test-9999.eu-central-1.aws.neon.tech/neondb";
    expect(() =>
      assertSafeResetTarget({ nodeEnv: "test", testUrl, productionUrls: [undefined, undefined] }),
    ).toThrow(/DATABASE_URL/);
    expect(() =>
      assertSafeResetTarget({ nodeEnv: "test", testUrl: undefined, productionUrls: ["x"] }),
    ).toThrow(/TEST_DATABASE_URL/);
    expect(() =>
      assertSafeResetTarget({
        nodeEnv: "development",
        testUrl,
        productionUrls: ["postgresql://a/b"],
      }),
    ).toThrow(/NODE_ENV/);
  });

  it("[PLT-011] getDb returns one pooled client per process", () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "x".repeat(32));
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://localhost:3000");
    vi.stubEnv("DATABASE_URL", "postgresql://user:pass@localhost/db");
    expect(getDb()).toBe(getDb());
  });
});
