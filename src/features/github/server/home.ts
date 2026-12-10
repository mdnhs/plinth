import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { githubUsername, readSiteSettings } from "@/features/site-settings";
import { cacheTags } from "@/server/cache";
import { getDb, type Db } from "@/server/db/client";
import type { GithubCalendar } from "../schemas/github";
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

/**
 * Uncached read of the public view (GHB-003, GHB-068): the username from site settings and the snapshot row only;
 * it never calls GitHub. A snapshot of another login is ignored (case-insensitive). A stored calendar is shown even
 * when the last refresh failed. Any read failure (a missing table included) is `absent`, logged without details.
 */
export async function readGithubHome(deps: { db?: Db } = {}): Promise<GithubHomeView> {
  try {
    const db = deps.db ?? getDb();
    const username = (await readSiteSettings(db)).github.username;
    if (!username || !githubUsername.safeParse(username).success) return { state: "absent" };
    // Built from the validated login only (GHB-066).
    const profileUrl = `https://github.com/${username}`;
    const row = await readGithubSnapshot({ db });
    if (!row || !sameGithubUser(row.username, username))
      return { state: "pending", username, profileUrl };
    const calendar = storedCalendar(row.calendar);
    if (calendar && row.fetchedAt) {
      return {
        state: "ready",
        username,
        profileUrl,
        calendar,
        total: calendar.total,
        fetchedAt: row.fetchedAt.toISOString(),
      };
    }
    return { state: row.lastErrorCode ? "error" : "pending", username, profileUrl };
  } catch {
    console.error("github home read failed");
    return { state: "absent" };
  }
}

/**
 * The cached public read (GHB-003): tagged `github` and `site-settings` and kept until a write revalidates one,
 * so `/` stays prerendered and a refresh or a settings save reaches it without a redeploy.
 */
export async function getGithubHome(): Promise<GithubHomeView> {
  "use cache";
  cacheTag(cacheTags.github, cacheTags.siteSettings);
  cacheLife("max");
  return readGithubHome();
}
