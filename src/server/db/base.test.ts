import path from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createDb, getDb } from "./client";
import { siteSettings } from "./schema";
import { seed } from "./seed";
import { resetTestDb } from "./test-helpers";

const testUrl = process.env.TEST_DATABASE_URL;
const migrationsFolder = path.join(process.cwd(), "drizzle");

afterEach(() => vi.unstubAllEnvs());

describe.skipIf(!testUrl)("base schema on the test database", () => {
  const { db, pool } = createDb(testUrl as string);

  beforeAll(async () => {
    await migrate(db, { migrationsFolder });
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
    await expect(db.insert(siteSettings).values({ id: 2, title: "Other" })).rejects.toThrow();
    await expect(db.update(siteSettings).set({ mode: "sepia" })).rejects.toThrow();
    await expect(db.update(siteSettings).set({ accent: "pink" })).rejects.toThrow();
    expect(await db.select().from(siteSettings)).toHaveLength(1);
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

  it("[PLT-011] resetTestDb refuses when it would target the configured DATABASE_URL", async () => {
    vi.stubEnv("TEST_DATABASE_URL", "postgresql://u:p@same-host.invalid/db");
    vi.stubEnv("DATABASE_URL", "postgresql://u:p@same-host.invalid/db");
    await expect(resetTestDb()).rejects.toThrow(/DATABASE_URL/);
  });

  it("[PLT-011] getDb returns one pooled client per process", () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "x".repeat(32));
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://localhost:3000");
    vi.stubEnv("DATABASE_URL", "postgresql://user:pass@localhost/db");
    expect(getDb()).toBe(getDb());
  });
});
