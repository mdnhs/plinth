import { eq, sql } from "drizzle-orm";
import { Pool } from "pg";
import { it } from "vitest";
import type { Db } from "@/server/db/client";
import { githubSnapshot, siteSettings } from "@/server/db/schema";
import { seed } from "@/server/db/seed";
import { testDbNotReadyReason } from "@/server/db/test-ready";
import { saveSecret } from "@/server/secrets-store";
import type { GithubCalendar } from "../../schemas/github";

/** Key material for the encrypted token in db tests; never the app's BETTER_AUTH_SECRET. */
export const testKeySource = () => "g".repeat(40);

/**
 * Why the db tests cannot run (and a failing test in CI), or undefined when the test branch is ready. The test
 * file passes its environment in (`TEST_DATABASE_URL`, `CI`): only test files may read `process.env`.
 */
export async function githubDbNotReady(
  caseId: string,
  env: { testUrl: string | undefined; ci: boolean },
): Promise<string | undefined> {
  const { testUrl } = env;
  let reason = await testDbNotReadyReason(testUrl);
  if (!reason) {
    const probe = new Pool({ connectionString: testUrl, max: 1, connectionTimeoutMillis: 5000 });
    try {
      await probe.query("select 1 from github_snapshot limit 1");
      await probe.query("select 1 from site_settings limit 1");
    } catch {
      reason = "github_snapshot or site_settings missing (run `pnpm db:migrate:test`)";
    } finally {
      await probe.end().catch(() => {});
    }
  }
  if (reason) {
    const message = `Integration tests need a prepared test branch: ${reason}`;
    if (env.ci) {
      it(`[${caseId}] the test database is prepared in CI`, () => {
        throw new Error(message);
      });
    } else {
      console.warn(`[skipped] ${message}`);
    }
  }
  return reason;
}

/** Seeds the default rows, then sets the GitHub username and (optionally) stores the token encrypted. */
export async function configureGithub(
  db: Db,
  input: { username: string | null; token?: string },
): Promise<void> {
  await seed(db);
  await db
    .update(siteSettings)
    .set({ githubUsername: input.username })
    .where(eq(siteSettings.id, 1));
  if (input.token !== undefined)
    await saveSecret("github.token", input.token, { db, keySource: testKeySource });
}

/** Writes the snapshot row directly, as a previous refresh would have. */
export async function writeSnapshot(
  db: Db,
  row: {
    username: string;
    calendar?: GithubCalendar | null;
    fetchedAgo?: string | null;
    attemptedAgo?: string | null;
    lastErrorCode?: string | null;
    rateLimitIn?: string | null;
  },
): Promise<void> {
  const ago = (value: string | null | undefined) =>
    value ? sql`now() - ${value}::interval` : null;
  await db.delete(githubSnapshot);
  await db.insert(githubSnapshot).values({
    id: 1,
    username: row.username,
    calendar: row.calendar ?? null,
    total: row.calendar?.total ?? null,
    fetchedAt: row.calendar ? ago(row.fetchedAgo ?? "1 hour") : null,
    lastAttemptAt: ago(row.attemptedAgo ?? row.fetchedAgo),
    lastErrorCode: row.lastErrorCode ?? null,
    lastErrorAt: row.lastErrorCode ? sql`now()` : null,
    rateLimitResetAt: row.rateLimitIn ? sql`now() + ${row.rateLimitIn}::interval` : null,
  });
}

export async function readSnapshotRow(db: Db) {
  const [row] = await db.select().from(githubSnapshot);
  return row;
}
