import "server-only";
import { eq } from "drizzle-orm";
import { getDb, type Db } from "@/server/db/client";
import { githubSnapshot, type GithubSnapshotRow } from "@/server/db/schema";
import { githubCalendarSchema, type GithubCalendar } from "../schemas/github";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type GithubExecutor = Db | Tx;

export type GithubSnapshotDeps = { db?: Db };

/** The single row's key (GHB-001). */
export const SNAPSHOT_ID = 1;

/** GitHub logins are case-insensitive: `AlexRivera` and `alexrivera` are one account (GHB-003). */
export function sameGithubUser(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  return a != null && b != null && a.toLowerCase() === b.toLowerCase();
}

/**
 * A settings write that replaces or removes the username drops the old snapshot in the same transaction
 * (GHB-007, OD-274): another account's calendar is never shown under the new handle. A case-only change keeps it.
 */
export function githubSnapshotReplaced(previous: string | null, next: string | null): boolean {
  return previous !== null && !sameGithubUser(previous, next);
}

/**
 * Whether a GitHub save must refresh (GHB-006): a new or changed username (case included, so the display follows)
 * or a newly saved token, with a username to fetch. A save that changes nothing GitHub-related makes no request.
 */
export function githubSaveNeedsRefresh(input: {
  previousUsername: string | null;
  nextUsername: string | null;
  tokenSaved: boolean;
}): boolean {
  if (input.nextUsername === null) return false;
  return input.tokenSaved || input.previousUsername !== input.nextUsername;
}

/** The stored calendar when it still has the model's shape; anything else counts as no calendar. */
export function storedCalendar(value: unknown): GithubCalendar | null {
  const parsed = githubCalendarSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** Uncached read of the snapshot row for the admin (GHB-030); null when there is none. */
export async function readGithubSnapshot(
  deps: GithubSnapshotDeps = {},
): Promise<GithubSnapshotRow | null> {
  const [row] = await (deps.db ?? getDb())
    .select()
    .from(githubSnapshot)
    .where(eq(githubSnapshot.id, SNAPSHOT_ID));
  return row ?? null;
}

/** Deletes the snapshot; called inside the settings transaction when the username changes (GHB-007). */
export async function deleteGithubSnapshot(tx: GithubExecutor): Promise<void> {
  await tx.delete(githubSnapshot).where(eq(githubSnapshot.id, SNAPSHOT_ID));
}
