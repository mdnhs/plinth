import "server-only";
import { readSiteSettings, type SiteSettings } from "@/features/site-settings";
import type { KeySource } from "@/server/crypto/secrets";
import { getDb, type Db } from "@/server/db/client";
import type { GithubSnapshotRow } from "@/server/db/schema";
import { secretStatusFor } from "@/server/secrets-store";
import { isGithubFailureCode, type GithubFailureCode } from "../lib/failure-codes";
import { GITHUB_TOKEN_KEY, githubTokenReadable } from "./refresh";
import { readGithubSnapshot, sameGithubUser, storedCalendar } from "./snapshot";

/** The public state names of GHB-003, as the admin sees them for the saved username. */
export type GithubSyncState = "absent" | "pending" | "error" | "ready";

/**
 * The admin GitHub status (GHB-030): the username with the settings version, the write-only token status
 * (`configured`, `updatedAt`, `unreadable`; never the value or any part of it, GHB-020, OD-263) and the last sync.
 * Dates are ISO strings.
 */
export type GithubAdminView = {
  username: string | null;
  version: number;
  token: { configured: boolean; updatedAt: string | null; unreadable: boolean };
  sync: {
    state: GithubSyncState;
    fetchedAt: string | null;
    total: number | null;
    lastError: { code: GithubFailureCode; at: string | null } | null;
    rateLimitResetAt: string | null;
  };
};

export type GithubAdminViewDeps = { db?: Db; keySource?: KeySource };

const iso = (date: Date | null | undefined) => (date ? date.toISOString() : null);

/** The sync part from the snapshot row; a row left for another login counts as no row (GHB-003, GHB-007). */
export function githubSyncOf(
  username: string | null,
  row: GithubSnapshotRow | null,
): GithubAdminView["sync"] {
  const mine = username !== null && row !== null && sameGithubUser(row.username, username);
  const calendar = mine ? storedCalendar(row.calendar) : null;
  const ready = calendar !== null && Boolean(row?.fetchedAt);
  const code =
    mine && row.lastErrorCode && isGithubFailureCode(row.lastErrorCode) ? row.lastErrorCode : null;
  const state: GithubSyncState =
    username === null ? "absent" : ready ? "ready" : code ? "error" : "pending";
  return {
    state,
    fetchedAt: ready ? iso(row?.fetchedAt) : null,
    total: ready ? calendar.total : null,
    lastError: code ? { code, at: iso(row?.lastErrorAt) } : null,
    // The reset belongs to the token, so it is shown whatever login the row holds.
    rateLimitResetAt: iso(row?.rateLimitResetAt),
  };
}

/** Uncached admin read (GHB-030, GHB-023): settings, the token status and the snapshot row. */
export async function readGithubAdminView(
  deps: GithubAdminViewDeps = {},
  settings?: SiteSettings,
): Promise<GithubAdminView> {
  const db = deps.db ?? getDb();
  const current = settings ?? (await readSiteSettings(db));
  const username = current.github.username;
  const [status] = await secretStatusFor([GITHUB_TOKEN_KEY], { db });
  const configured = status?.configured ?? false;
  const unreadable = configured
    ? !(await githubTokenReadable({ db, keySource: deps.keySource }))
    : false;
  const row = await readGithubSnapshot({ db });
  return {
    username,
    version: current.version,
    token: { configured, updatedAt: iso(status?.updatedAt), unreadable },
    sync: githubSyncOf(username, row),
  };
}
