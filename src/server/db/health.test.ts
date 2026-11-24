import { afterEach, describe, expect, it, vi } from "vitest";
import { sql } from "drizzle-orm";
import { createDb, getDb } from "./client";
import { checkDb } from "./health";

const testUrl = process.env.TEST_DATABASE_URL;

afterEach(() => vi.unstubAllEnvs());

describe("database client", () => {
  // Needs a real database: set TEST_DATABASE_URL in .env.test (see .env.test.example).
  it.skipIf(!testUrl)("[DB-001] checkDb returns true against the test database", async () => {
    expect(await checkDb(testUrl)).toBe(true);
  });

  it("[DB-002] checkDb returns false quickly for an unreachable host and never throws", async () => {
    const started = Date.now();
    await expect(checkDb("postgresql://user:pass@unreachable.invalid/db")).resolves.toBe(false);
    expect(Date.now() - started).toBeLessThan(6000);
  });

  // Transactions need a real connection (node-postgres); the Neon HTTP driver cannot run them.
  it.skipIf(!testUrl)(
    "[DB-004] the client runs a transaction and rolls back on error",
    async () => {
      const { db, pool } = createDb(testUrl as string);
      const probe = `plinth_tx_probe_${Date.now()}`;
      try {
        await db.transaction(async (tx) => {
          await tx.execute(sql.raw(`create temporary table ${probe} (id int) on commit drop`));
          await tx.execute(sql.raw(`insert into ${probe} values (1)`));
        });
        await expect(
          db.transaction(async (tx) => {
            await tx.execute(sql`select 1`);
            throw new Error("force rollback");
          }),
        ).rejects.toThrow("force rollback");
      } finally {
        await pool.end();
      }
    },
  );

  it("[DB-003] getDb returns the same instance on repeated calls", () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "x".repeat(32));
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://localhost:3000");
    vi.stubEnv("DATABASE_URL", "postgresql://user:pass@localhost/db");
    expect(getDb()).toBe(getDb());
  });
});
