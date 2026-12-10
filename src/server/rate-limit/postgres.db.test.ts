import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createDb } from "../db/client";
import { testDbNotReadyReason } from "../db/test-ready";
import { rateLimit as rateLimitTable } from "../db/schema";
import { like, sql } from "drizzle-orm";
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

// Own namespace so a leftover row from another suite can never collide; the serial db project already keeps files from running in parallel.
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
    for (let i = 0; i < 5; i++)
      expect(await rateLimit(name, "ip", opts, deps)).toEqual({ ok: true });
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

  const keysOf = async (prefix: string) =>
    (
      await db
        .select()
        .from(rateLimitTable)
        .where(like(rateLimitTable.name, `${prefix}%`))
    )
      .map((r) => `${r.name}/${r.key}`)
      .sort();

  it("[PLT-008] cleanup removes expired rows of any name, keeps live rows of any window length", async () => {
    await rateLimit(`${PREFIX}c-short`, "a", { limit: 5, windowSeconds: 10 }, deps); // expires t+10s
    await rateLimit(`${PREFIX}c-mid`, "a", { limit: 5, windowSeconds: 60 }, deps); // expires t+60s
    await rateLimit(`${PREFIX}c-long`, "a", { limit: 5, windowSeconds: 3600 }, deps); // expires t+1h
    clock = new Date(clock.getTime() + 61_000);
    await rateLimit(`${PREFIX}c-trigger`, "a", opts, deps); // cleanup runs for every name
    expect(await keysOf(`${PREFIX}c-`)).toEqual([`${PREFIX}c-long/a`, `${PREFIX}c-trigger/a`]);
  });

  it("[PLT-008] cleanup runs at most once per minute per process", async () => {
    await rateLimit(`${PREFIX}m-old`, "a", { limit: 5, windowSeconds: 1 }, deps);
    clock = new Date(clock.getTime() + 61_000);
    await rateLimit(`${PREFIX}m-x`, "a", opts, deps); // cleanup runs, m-old removed
    await rateLimit(`${PREFIX}m-old2`, "a", { limit: 5, windowSeconds: 1 }, deps);
    clock = new Date(clock.getTime() + 30_000);
    await rateLimit(`${PREFIX}m-y`, "a", opts, deps); // 30s after last cleanup: skipped
    expect(await keysOf(`${PREFIX}m-`)).toContain(`${PREFIX}m-old2/a`);
    clock = new Date(clock.getTime() + 31_000);
    await rateLimit(`${PREFIX}m-z`, "a", opts, deps); // a minute passed: runs
    expect(await keysOf(`${PREFIX}m-`)).not.toContain(`${PREFIX}m-old2/a`);
  });

  it("[PLT-008] the bounded cleanup loops until more than one batch of expired rows is drained", async () => {
    await db.execute(sql`
      insert into rate_limit (name, key, window_start, count, expires_at)
      select ${`${PREFIX}drain`}, 'k' || g, ${clock.toISOString()}::timestamptz, 1, ${new Date(clock.getTime() + 1000).toISOString()}::timestamptz
      from generate_series(1, 250) g`);
    clock = new Date(clock.getTime() + 61_000);
    await rateLimit(`${PREFIX}drain-trigger`, "a", opts, deps);
    expect(await keysOf(`${PREFIX}drain`)).toEqual([`${PREFIX}drain-trigger/a`]);
  });

  it("[PLT-006] rejects a limit or windowSeconds that is not a positive integer", async () => {
    for (const bad of [0, -1, 1.5, Number.NaN]) {
      await expect(
        rateLimit(`${PREFIX}v`, "a", { limit: bad, windowSeconds: 60 }, deps),
      ).rejects.toThrow();
      await expect(
        rateLimit(`${PREFIX}v`, "a", { limit: 5, windowSeconds: bad }, deps),
      ).rejects.toThrow();
    }
  });

  it("[PLT-006] the stored count never grows past limit + 1", async () => {
    const name = `${PREFIX}cap`;
    for (let i = 0; i < 12; i++) await rateLimit(name, "a", opts, deps);
    const [row] = await db.select().from(rateLimitTable).where(like(rateLimitTable.name, name));
    expect(row?.count).toBe(6);
  });
});
