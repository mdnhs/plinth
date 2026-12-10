import "server-only";
import { and, eq, sql, type SQL } from "drizzle-orm";
import { readSiteSettings } from "@/features/site-settings";
import { cacheTags, commitAndRevalidate } from "@/server/cache";
import { ReenterRequiredError, type KeySource } from "@/server/crypto/secrets";
import { getDb, type Db } from "@/server/db/client";
import { githubSnapshot } from "@/server/db/schema";
import { readSecret } from "@/server/secrets-store";
import { fetchContributionCalendar, type GithubClientDeps } from "./client";
import type { GithubFailureCode, GithubWarning } from "./errors";
import { SNAPSHOT_ID } from "./snapshot";

/** The secrets-store key of the token (SET-007). */
export const GITHUB_TOKEN_KEY = "github.token";

/** Who asked for the refresh; it decides the throttle (GHB-005). */
export type RefreshTrigger = "owner" | "cron" | "retry";

/** The daily job skips while the last success is younger than this (GHB-005, GHB-034). */
export const CRON_MIN_AGE = "20 hours";
/** The public Retry, and the cron's single-flight guard, skip while the last attempt is younger than this. */
export const RETRY_MIN_AGE = "10 minutes";
/** A rate limit without a reset header still blocks automatic refreshes this long. */
const DEFAULT_RATE_LIMIT_SECONDS = 60;

export type RefreshDeps = GithubClientDeps & { db?: Db; keySource?: KeySource };

export type RefreshResult =
  | { ok: true; total: number; fetchedAt: Date; warnings: GithubWarning[] }
  | { ok: false; code: GithubFailureCode; retryAfter?: number }
  | { ok: false; code: "throttled" };

const sameUser = (login: string): SQL => sql`lower(${githubSnapshot.username}) = lower(${login})`;
const resetPassed: SQL = sql`(${githubSnapshot.rateLimitResetAt} is null or ${githubSnapshot.rateLimitResetAt} <= now())`;
const attemptOlderThan = (age: string): SQL =>
  sql`(${githubSnapshot.lastAttemptAt} is null or ${githubSnapshot.lastAttemptAt} < now() - ${age}::interval)`;

/**
 * The age condition of the claim (GHB-005). `owner` (save, Test connection) bypasses the ages. `cron` needs a
 * success older than 20 hours and, so two concurrent jobs make one request, no attempt in the last 10 minutes.
 * `retry` needs no attempt in the last 10 minutes.
 */
function ageCondition(trigger: RefreshTrigger): SQL | undefined {
  if (trigger === "owner") return undefined;
  const attempt = attemptOlderThan(RETRY_MIN_AGE);
  if (trigger === "retry") return attempt;
  return sql`(${githubSnapshot.fetchedAt} is null or ${githubSnapshot.fetchedAt} < now() - ${CRON_MIN_AGE}::interval) and ${attempt}`;
}

function secondsUntil(at: Date, now: Date): number {
  return Math.max(1, Math.ceil((at.getTime() - now.getTime()) / 1000));
}

/**
 * Whether the stored token can still be decrypted (GHB-023): false after `BETTER_AUTH_SECRET` was rotated, so the
 * admin asks for it again. The decrypted value is dropped here and never leaves this module (GHB-020); with no stored
 * token it answers true (nothing is unreadable). Database errors propagate.
 */
export async function githubTokenReadable(
  deps: { db?: Db; keySource?: KeySource } = {},
): Promise<boolean> {
  try {
    await readSecret(GITHUB_TOKEN_KEY, { db: deps.db ?? getDb(), keySource: deps.keySource });
    return true;
  } catch (error) {
    if (error instanceof ReenterRequiredError) return false;
    throw error;
  }
}

/**
 * A token that cannot be decrypted while nothing is shown yet (no row, or no calendar and no failure for this login):
 * the code `token_unreadable` is recorded and `github` revalidated, so the public section is hidden instead of a
 * loading frame nothing can resolve (OD-269 amended, GHB-023). A stored calendar or an earlier failure is kept as it
 * is. No request is made and no other column changes.
 */
async function recordUnreadable(db: Db, login: string): Promise<void> {
  const [row] = await db
    .select({
      username: githubSnapshot.username,
      calendar: githubSnapshot.calendar,
      lastErrorCode: githubSnapshot.lastErrorCode,
    })
    .from(githubSnapshot)
    .where(eq(githubSnapshot.id, SNAPSHOT_ID));
  if (
    row &&
    (row.username.toLowerCase() !== login.toLowerCase() ||
      row.calendar !== null ||
      row.lastErrorCode)
  )
    return;
  await commitAndRevalidate([cacheTags.github], () =>
    db
      .insert(githubSnapshot)
      .values({
        id: SNAPSHOT_ID,
        username: login,
        lastErrorCode: "token_unreadable",
        lastErrorAt: sql`now()`,
      })
      .onConflictDoUpdate({
        target: githubSnapshot.id,
        set: { lastErrorCode: "token_unreadable", lastErrorAt: sql`now()` },
        where: and(
          sameUser(login),
          sql`${githubSnapshot.calendar} is null`,
          sql`${githubSnapshot.lastErrorCode} is null`,
        ),
      }),
  );
}

/**
 * Refreshes the stored calendar (GHB-004, GHB-005, GHB-023). Reads the username and the token (the only
 * `readSecret` of the feature), claims the row with one conditional `UPDATE … RETURNING` so concurrent calls make
 * at most one GitHub request, calls the client and stores the outcome. A success replaces the calendar and
 * revalidates `github`; a failure keeps the calendar, records the code and revalidates only when the public state
 * moves from pending to error. Never throws for GitHub or network failures (database errors propagate).
 */
export async function refreshGithubSnapshot(
  opts: { trigger: RefreshTrigger },
  deps: RefreshDeps = {},
): Promise<RefreshResult> {
  const db = deps.db ?? getDb();
  const now = deps.now ?? (() => new Date());

  const login = (await readSiteSettings(db)).github.username;
  if (!login) return { ok: false, code: "not_configured" };
  let token: string | null;
  try {
    token = await readSecret(GITHUB_TOKEN_KEY, { db, keySource: deps.keySource });
  } catch (error) {
    if (error instanceof ReenterRequiredError) {
      await recordUnreadable(db, login);
      return { ok: false, code: "token_unreadable" };
    }
    throw error;
  }
  if (!token) return { ok: false, code: "not_configured" };

  // The row exists for this login. A row left for another login (only possible through the generic settings
  // PATCH) is reset: its calendar is never kept under the new handle (GHB-007), and the public read already
  // ignores it, so nothing visible changes here.
  await db
    .insert(githubSnapshot)
    .values({ id: SNAPSHOT_ID, username: login })
    .onConflictDoNothing({ target: githubSnapshot.id });
  await db
    .update(githubSnapshot)
    .set({
      username: login,
      calendar: null,
      total: null,
      fetchedAt: null,
      lastAttemptAt: null,
      lastErrorCode: null,
      lastErrorAt: null,
    })
    .where(and(eq(githubSnapshot.id, SNAPSHOT_ID), sql`not ${sameUser(login)}`));

  const [claimed] = await db
    .update(githubSnapshot)
    .set({ lastAttemptAt: sql`now()` })
    .where(
      and(
        eq(githubSnapshot.id, SNAPSHOT_ID),
        sameUser(login),
        resetPassed,
        ageCondition(opts.trigger),
      ),
    )
    .returning({ calendar: githubSnapshot.calendar, lastErrorCode: githubSnapshot.lastErrorCode });

  if (!claimed) {
    const [row] = await db
      .select({ rateLimitResetAt: githubSnapshot.rateLimitResetAt })
      .from(githubSnapshot)
      .where(eq(githubSnapshot.id, SNAPSHOT_ID));
    const reset = row?.rateLimitResetAt;
    if (reset && reset.getTime() > now().getTime())
      return { ok: false, code: "rate_limited", retryAfter: secondsUntil(reset, now()) };
    return { ok: false, code: "throttled" };
  }

  const result = await fetchContributionCalendar({ login, token }, deps);
  const mine = and(eq(githubSnapshot.id, SNAPSHOT_ID), sameUser(login));

  if (result.ok) {
    const { calendar, warnings } = result;
    const [row] = await commitAndRevalidate([cacheTags.github], () =>
      db
        .update(githubSnapshot)
        .set({
          username: login,
          calendar,
          total: calendar.total,
          fetchedAt: sql`now()`,
          lastErrorCode: null,
          lastErrorAt: null,
          rateLimitResetAt: null,
        })
        .where(mine)
        .returning({ fetchedAt: githubSnapshot.fetchedAt }),
    );
    return { ok: true, total: calendar.total, fetchedAt: row?.fetchedAt ?? now(), warnings };
  }

  const resetAt =
    result.code === "rate_limited"
      ? (result.resetAt ?? new Date(now().getTime() + DEFAULT_RATE_LIMIT_SECONDS * 1000))
      : undefined;
  const record = () =>
    db
      .update(githubSnapshot)
      .set({
        lastErrorCode: result.code,
        lastErrorAt: sql`now()`,
        ...(resetAt ? { rateLimitResetAt: resetAt } : {}),
      })
      .where(mine);
  // Pending (no calendar, no failure yet) becomes error: the public view changes, so it is revalidated.
  if (claimed.calendar === null && claimed.lastErrorCode === null)
    await commitAndRevalidate([cacheTags.github], record);
  else await record();

  return resetAt
    ? { ok: false, code: result.code, retryAfter: secondsUntil(resetAt, now()) }
    : { ok: false, code: result.code };
}
