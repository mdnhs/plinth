import { getDb, type Db } from "@/server/db/client";
import { isUndefinedTable, pgCode } from "./errors";
import { purge, readSettingsRow } from "./queries";

export type PurgeDeps = { db?: Db };

/** At most one best-effort purge per process in this interval (MSG-007). */
export const PURGE_INTERVAL_MS = 10 * 60 * 1000;

/**
 * Removes for good the messages deleted more than 10 minutes ago and the Done messages older than the retention
 * period (MSG-007, OD-247). A database without the messages tables purges nothing.
 */
export async function purgeMessages(
  now: Date,
  deps: PurgeDeps = {},
): Promise<{ deleted: number; expired: number }> {
  const db = deps.db ?? getDb();
  try {
    const { retentionDays } = await readSettingsRow(db);
    return await purge(db, now, retentionDays);
  } catch (error) {
    if (isUndefinedTable(error)) return { deleted: 0, expired: 0 };
    throw error;
  }
}

let lastRun = Number.NEGATIVE_INFINITY;

/** Forgets the last run (tests). */
export function resetPurgeThrottle(): void {
  lastRun = Number.NEGATIVE_INFINITY;
}

/**
 * The best-effort purge the inbox read and a submission run (MSG-007): at most once per 10 minutes per process, and
 * a failure never fails the caller. The log line carries only the SQLSTATE, never a row's values (MSG-012).
 */
export async function purgeBestEffort(now: Date, deps: PurgeDeps = {}): Promise<void> {
  if (now.getTime() - lastRun < PURGE_INTERVAL_MS) return;
  lastRun = now.getTime();
  try {
    await purgeMessages(now, deps);
  } catch (error) {
    console.error(`messages purge skipped (${pgCode(error) ?? "error"})`);
  }
}
