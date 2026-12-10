import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { githubUsername, readSiteSettings } from "@/features/site-settings";
import { cacheTags } from "@/server/cache";
import { getDb, type Db } from "@/server/db/client";
import { secretStatusFor } from "@/server/secrets-store";
import type { GithubCalendar } from "../schemas/github";
import { GITHUB_TOKEN_KEY } from "./refresh";
import { readGithubSnapshot, sameGithubUser, storedCalendar } from "./snapshot";


/** What the home section and the hero stat render (GHB-003). Never the token, never an error code. */
export type GithubHomeView =
  | { state: "absent" }
  | { state: "pending" | "error"; username: string; profileUrl: string }
  | {
      state: "ready";
      username: string;
      profileUrl: string;
      calendar: GithubCalendar;
      total: number;
      fetchedAt: string;
    };

/** The view from the database; throws when a read fails. Never calls GitHub. */
async function loadGithubHome(db: Db): Promise<GithubHomeView> {
  const username = (await readSiteSettings(db)).github.username;
  if (!username || !githubUsername.safeParse(username).success) return { state: "absent" };
  // Built from the validated login only (GHB-066).
  const profileUrl = `https://github.com/${username}`;
  const stored = await readGithubSnapshot({ db });
  const row = stored && sameGithubUser(stored.username, username) ? stored : null;
  const calendar = row ? storedCalendar(row.calendar) : null;
  if (row && calendar && row.fetchedAt) {
    return {
      state: "ready",
      username,
      profileUrl,
      calendar,
      total: calendar.total,
      fetchedAt: row.fetchedAt.toISOString(),
    };
  }
  // No calendar to show (OD-269 amended): with no token stored, or a token recorded as unreadable, nothing can fill
  // the section until the owner enters one, so it is hidden instead of a loading frame that never resolves. Only
  // the token's metadata is read here, never its value.
  const [token] = await secretStatusFor([GITHUB_TOKEN_KEY], { db });
  if (!token?.configured || row?.lastErrorCode === "token_unreadable") return { state: "absent" };
  return { state: row?.lastErrorCode ? "error" : "pending", username, profileUrl };
}

/** Next's control-flow rejections (prerender abort, dynamic usage) carry a `digest` and must reach Next. */
export function isNextControlFlow(error: unknown): boolean {
  return typeof error === "object" && error !== null && "digest" in error;
}

/**
 * Uncached read of the public view (GHB-003, GHB-068): the username from site settings and the snapshot row only;
 * it never calls GitHub. A snapshot of another login is ignored (case-insensitive). A stored calendar is shown even
 * when the last refresh failed. A failed read (a missing table included) is `absent`, logged without details;
 * Next's control-flow rejections are rethrown (ADM-016).
 */
export async function readGithubHome(deps: { db?: Db } = {}): Promise<GithubHomeView> {
  try {
    return await loadGithubHome(deps.db ?? getDb());
  } catch (error) {
    if (isNextControlFlow(error)) throw error;
    console.error("github home read failed");
    return { state: "absent" };
  }
}

/**
 * The cached public read (GHB-003): tagged `github` and `site-settings` and kept until a write revalidates one,
 * so `/` stays prerendered and a refresh or a settings save reaches it without a redeploy. A failed read rejects
 * (as the other cached home reads): an error is never cached, so a database blip cannot hide the section until
 * the next write. The caller decides what to render.
 */
export async function getGithubHome(): Promise<GithubHomeView> {
  "use cache";
  cacheTag(cacheTags.github, cacheTags.siteSettings);
  cacheLife("max");
  return loadGithubHome(getDb());
}
