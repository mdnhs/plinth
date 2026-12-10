import { Pool } from "pg";
import { afterAll, describe, expect, it } from "vitest";
import { cacheTags } from "@/server/cache/tags";
import { testDbNotReadyReason } from "@/server/db/test-ready";

const testUrl = process.env.TEST_DATABASE_URL;

async function notReadyReason(): Promise<string | undefined> {
  const base = await testDbNotReadyReason(testUrl);
  if (base) return base;
  const probe = new Pool({ connectionString: testUrl, max: 1, connectionTimeoutMillis: 5000 });
  try {
    await probe.query("select 1 from github_snapshot limit 1");
    return undefined;
  } catch {
    return "github_snapshot table missing (run `pnpm db:migrate:test`)";
  } finally {
    await probe.end().catch(() => {});
  }
}

const notReady = await notReadyReason();
if (notReady) {
  const message = `Integration tests need a prepared test branch: ${notReady}`;
  if (process.env.CI) {
    it("[GHB-001] the test database is prepared in CI", () => {
      throw new Error(message);
    });
  } else {
    console.warn(`[skipped] ${message}`);
  }
}

const pool = notReady ? undefined : new Pool({ connectionString: testUrl, max: 1 });
afterAll(async () => {
  await pool?.end().catch(() => {});
});

describe.skipIf(Boolean(notReady))("github_snapshot schema", () => {
  it("[GHB-001] the table is a single row with no token or secret column", async () => {
    const cols = await pool!.query<{ column_name: string }>(
      "select column_name from information_schema.columns where table_name = 'github_snapshot'",
    );
    const names = cols.rows.map((r) => r.column_name);
    expect(names).toEqual(
      expect.arrayContaining([
        "id",
        "username",
        "calendar",
        "total",
        "fetched_at",
        "last_attempt_at",
        "last_error_code",
        "last_error_at",
        "rate_limit_reset_at",
        "updated_at",
      ]),
    );
    expect(names.filter((n) => /token|secret/i.test(n))).toEqual([]);

    const client = await pool!.connect();
    try {
      await client.query("begin");
      // Other github db tests may leave the row behind; the delete is rolled back with the rest.
      await client.query("delete from github_snapshot");
      await client.query("insert into github_snapshot (username) values ('octocat')");
      const row = await client.query("select id from github_snapshot");
      expect(row.rows[0].id).toBe(1);
      await client.query("savepoint s");
      await expect(
        client.query("insert into github_snapshot (id, username) values (2, 'other')"),
      ).rejects.toThrow(/check/i);
      await client.query("rollback to savepoint s");
    } finally {
      await client.query("rollback").catch(() => {});
      client.release();
    }
  });
});

describe("cache tags", () => {
  it("[GHB-008] the github tag is registered as github", () => {
    expect(cacheTags.github).toBe("github");
  });
});
