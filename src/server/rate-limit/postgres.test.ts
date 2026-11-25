import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createDb } from "../db/client";
import { testDbNotReadyReason } from "../db/test-ready";
import { rateLimit as rateLimitTable } from "../db/schema";
import { like } from "drizzle-orm";
import { rateLimit, resetRateLimitCleanup } from "./postgres";

const testUrl = process.env.TEST_DATABASE_URL;
const notReady = await testDbNotReadyReason(testUrl);
if (notReady) {
  const message = `Integration tests need a prepared test branch: ${notReady}. Run \`pnpm db:migrate:test\`.`;
  if (process.env.CI) {
    // Fail loudly in CI instead of silently skipping.
    it("[PLT-006] the test database is prepared in CI", () => {
      throw new Error(message);
    });
  } else {
    console.warn(`[skipped] ${message}`);
  }
}

// Own namespace: this file never truncates, so it cannot race other DB test files.
const PREFIX = "plt-rl-test-";

describe.skipIf(Boolean(notReady))("postgres rate limiter on the test database", () => {
  const { db, pool } = createDb(testUrl as string);
  let clock = new Date("2030-01-01T00:00:00Z");
  const now = () => clock;
  const deps = { db, now };
  const opts = { limit: 5, windowSeconds: 60 };

  beforeEach(async () => {
    clock = new Date("2030-01-01T00:00:00Z");
    resetRateLimitCleanup();
    await db.delete(rateLimitTable).where(like(rateLimitTable.name, `${PREFIX}%`));
  });
  afterAll(async () => {
    await db.delete(rateLimitTable).where(like(rateLimitTable.name, `${PREFIX}%`));
    await pool.end();
  });

  it("[PLT-006] the first limit calls pass and the next fails with the remaining seconds", async () => {
    const name = `${PREFIX}boundary`;
    for (let i = 0; i < 5; i++) expect(await rateLimit(name, "ip", opts, deps)).toEqual({ ok: true });
    clock = new Date(clock.getTime() + 10_000);
    expect(await rateLimit(name, "ip", opts, deps)).toEqual({ ok: false, retryAfterSeconds: 50 });
    expect(await rateLimit(name, "other", opts, deps)).toEqual({ ok: true });
  });

  it("[PLT-007] 20 parallel calls with limit 5 allow exactly 5", async () => {
    const name = `${PREFIX}parallel`;
    const results = await Promise.all(
      Array.from({ length: 20 }, () => rateLimit(name, "ip", opts, deps)),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(5);
    expect(results.filter((r) => !r.ok)).toHaveLength(15);
  });

  it("[PLT-008] a new window starts after windowSeconds", async () => {
    const name = `${PREFIX}rollover`;
    for (let i = 0; i < 6; i++) await rateLimit(name, "ip", opts, deps);
    expect((await rateLimit(name, "ip", opts, deps)).ok).toBe(false);
    clock = new Date(clock.getTime() + 60_000);
    expect(await rateLimit(name, "ip", opts, deps)).toEqual({ ok: true });
  });

  it("[PLT-008] expired rows are cleaned at most once per minute per process", async () => {
    const name = `${PREFIX}cleanup`;
    await rateLimit(name, "old1", opts, deps);
    await rateLimit(name, "old2", opts, deps); // first call ran cleanup at t0, nothing expired yet
    clock = new Date(clock.getTime() + 61_000);
    await rateLimit(name, "fresh1", opts, deps); // cleanup runs: old1 and old2 expired and removed
    const count = async () =>
      (await db.select().from(rateLimitTable).where(like(rateLimitTable.name, name))).map((r) => r.key).sort();
    expect(await count()).toEqual(["fresh1"]);
    await rateLimit(name, "old3", { limit: 5, windowSeconds: 1 }, deps);
    clock = new Date(clock.getTime() + 30_000);
    await rateLimit(name, "fresh2", opts, deps); // within a minute of the last cleanup: no cleanup
    expect(await count()).toEqual(["fresh1", "fresh2", "old3"]);
    clock = new Date(clock.getTime() + 31_000);
    await rateLimit(name, "fresh3", opts, deps); // a minute passed: cleanup runs again
    expect(await count()).toEqual(["fresh2", "fresh3"]); // old3 and fresh1 expired and removed
  });
});
