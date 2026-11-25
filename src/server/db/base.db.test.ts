import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createDb, getDb } from "./client";
import { siteSettings } from "./schema";
import { seed } from "./seed";
import { Pool } from "pg";
import { assertNotProduction, markTestDatabase } from "./safe-target.mjs";
import { assertSafeResetTarget, resetTestDb } from "./test-helpers";

const testUrl = process.env.TEST_DATABASE_URL;

afterEach(() => vi.unstubAllEnvs());

// The suite never migrates or marks a database: it needs the test branch already prepared by
// `pnpm db:migrate:test`. Locally an unprepared or missing database skips with a message; CI=true fails.
async function notReadyReason(url: string | undefined): Promise<string | undefined> {
  if (!url) return "TEST_DATABASE_URL is missing from .env.test";
  const probe = new Pool({ connectionString: url, max: 1, connectionTimeoutMillis: 5000 });
  try {
    const marker = await probe.query("select 1 from _plinth_env where kind = 'test'");
    if (marker.rowCount !== 1) return "the database has no test marker";
    await probe.query("select 1 from site_settings limit 1");
    return undefined;
  } catch {
    return "the database is unreachable, unmarked or not migrated";
  } finally {
    await probe.end().catch(() => {});
  }
}
const notReady = await notReadyReason(testUrl);
if (notReady) {
  const message = `Integration tests need a prepared test branch: ${notReady}. Run \`pnpm db:migrate:test\`.`;
  if (process.env.CI) {
    it("[PLT-011] the test database is prepared in CI", () => {
      throw new Error(message);
    });
  } else {
    console.warn(`[skipped] ${message}`);
  }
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

describe.skipIf(Boolean(notReady))("base schema on the test database", () => {
  const { db, pool } = createDb(testUrl as string);

  beforeAll(async () => {
    await resetTestDb();
  });
  afterAll(async () => {
    await resetTestDb();
    await pool.end();
  });

  it("[PLT-010] seeding twice leaves exactly one default settings row", async () => {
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

  it("[PLT-008] rate_limit has an index on expires_at for the bounded cleanup", async () => {
    const { rows } = await pool.query<{ indexdef: string }>(
      "select indexdef from pg_indexes where tablename = 'rate_limit'",
    );
    expect(rows.some((r) => /\(expires_at\)/.test(r.indexdef))).toBe(true);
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
      await raw.query("insert into _plinth_env (kind) values ('test') on conflict do nothing");
      await raw.end();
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

  it("[PLT-011] the script guard and markTestDatabase refuse production and unknown targets", async () => {
    const direct = "postgresql://u:p@ep-cool-1234.eu-central-1.aws.neon.tech/neondb";
    const pooled = "postgresql://u:p@ep-cool-1234-pooler.eu-central-1.aws.neon.tech/neondb";
    const other = "postgresql://u:p@ep-test-9999.eu-central-1.aws.neon.tech/neondb";
    expect(() => assertNotProduction({ testUrl: other, productionUrls: [] })).toThrow(/neither/);
    expect(() => assertNotProduction({ testUrl: other, productionUrls: [undefined] })).toThrow(
      /neither/,
    );
    expect(() => assertNotProduction({ testUrl: undefined, productionUrls: [direct] })).toThrow(
      /TEST_DATABASE_URL/,
    );
    expect(() => assertNotProduction({ testUrl: direct, productionUrls: [pooled] })).toThrow(
      /production/,
    );
    expect(() =>
      assertNotProduction({ testUrl: pooled, productionUrls: [undefined, direct] }),
    ).toThrow(/production/);
    expect(() =>
      assertNotProduction({ testUrl: other, productionUrls: [pooled, direct] }),
    ).not.toThrow();
    // The guard runs before any connection is opened, so these reject without touching a database.
    await expect(markTestDatabase(direct, [pooled])).rejects.toThrow(/production/);
    await expect(markTestDatabase(other, [])).rejects.toThrow(/neither/);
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
