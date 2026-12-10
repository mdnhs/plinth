import "server-only";
import { registerHeroProofStat, type HeroProofStat } from "@/features/profile";
import {
  getHomepageLayout,
  registerSectionPresence,
  registerSectionSummary,
  type HomepageLayout,
  type SectionSummary,
} from "@/features/sections";
import { readSiteSettings } from "@/features/site-settings";
import { getDb } from "@/server/db/client";
import { relativeTime } from "@/shared/lib/relative-time";
import { formatStatValue } from "../lib/format";
import { githubSyncOf, type GithubAdminView } from "./admin-view";
import { getGithubHome, isNextControlFlow, type GithubHomeView } from "./home";
import { readGithubSnapshot } from "./snapshot";

/** The Figma order of the hero proof stats: years building, companies, contributions, case studies (OD-84). */
export const GITHUB_STAT_ORDER = 3;
/** The hero stat label as drawn in `123:7338` (OD-266). */
export const GITHUB_STAT_LABEL = "GitHub contributions this year";

/** The username and the last sync, as the Sections row needs them. */
export type GithubSyncStatus = { username: string | null; sync: GithubAdminView["sync"] };

export type GithubHookDeps = {
  /** The public view (default: the cached read tagged `github` and `site-settings`). */
  readHome?: () => Promise<GithubHomeView>;
  /** The homepage layout (default: the sections barrel's cached read tagged `homepage-layout`). */
  readLayout?: () => Promise<HomepageLayout>;
  /** The username and the last sync for the Sections row (default: the uncached settings and snapshot reads). */
  readSync?: () => Promise<GithubSyncStatus>;
  /** The clock of the relative times. */
  now?: () => Date;
};

/**
 * The Sections row line (GHB-046, `91:1440`): "Synced from @<username> · <relative time>" once a calendar is stored;
 * "Sync failed · <relative time>" in the error colour when no calendar is stored and the last attempt failed
 * (OD-261); no line without a username (SEC-012) or before the first attempt.
 */
export function githubSummary(status: GithubSyncStatus, now: Date): SectionSummary | null {
  const { username, sync } = status;
  if (!username) return null;
  if (sync.state === "ready" && sync.fetchedAt) {
    return { text: `Synced from @${username} · ${relativeTime(sync.fetchedAt, now)}` };
  }
  if (sync.state === "error" && sync.lastError) {
    const at = sync.lastError.at;
    return { text: at ? `Sync failed · ${relativeTime(at, now)}` : "Sync failed", tone: "error" };
  }
  return null;
}

/** The home section renders for a saved username: ready, pending (the loading frame) or error (GHB-003, PGS-063). */
export function githubSectionPresent(home: GithubHomeView): boolean {
  return home.state !== "absent";
}

/**
 * The hero's third proof stat (GHB-080): the total grouped as drawn ("1,045") with the drawn label, only for a ready
 * calendar with a total above 0 while the layout shows the `github` section (OD-273); otherwise null (PRO-046).
 */
export function githubHeroStat(home: GithubHomeView, layout: HomepageLayout): HeroProofStat | null {
  if (home.state !== "ready" || home.total <= 0) return null;
  const shown = layout.sections.some((section) => section.type === "github" && section.visible);
  return shown ? { value: formatStatValue(home.total), label: GITHUB_STAT_LABEL } : null;
}

/**
 * A rejected read (getGithubHome rejects on a database error, GHB-003) counts as "absent" for this request; Next's
 * control-flow rejections (a prerender abort carries a `digest`, ADM-016) are rethrown for React to handle.
 */
export async function orAbsent<T>(read: () => Promise<T>, absent: T): Promise<T> {
  try {
    return await read();
  } catch (error) {
    if (isNextControlFlow(error)) throw error;
    console.error("github read failed, treated as absent");
    return absent;
  }
}

async function readSyncStatus(): Promise<GithubSyncStatus> {
  const db = getDb();
  const username = (await readSiteSettings(db)).github.username;
  return { username, sync: githubSyncOf(username, await readGithubSnapshot({ db })) };
}

/**
 * Plugs GitHub into the other slices: the section presence (PGS-063), the Sections row summary (GHB-046) and the
 * hero proof stat (GHB-080). Presence and the stat read the cached `getGithubHome()`, so the cached home page and
 * `getHeroProofStats()` pick up its `github` tag; the stat reads the layout through the sections barrel, so its
 * `homepage-layout` tag joins the profile cache entry. No admin nav count, no Overview source (OD-276), no sitemap
 * entry and no SEO rule.
 */
export function registerGithubHooks(deps: GithubHookDeps = {}): void {
  const readHome = deps.readHome ?? getGithubHome;
  const readLayout = deps.readLayout ?? getHomepageLayout;
  const readSync = deps.readSync ?? readSyncStatus;
  const now = deps.now ?? (() => new Date());
  const absent: GithubHomeView = { state: "absent" };

  registerSectionPresence("github", async () =>
    githubSectionPresent(await orAbsent(readHome, absent)),
  );
  registerSectionSummary("github", async () => githubSummary(await readSync(), now()));
  registerHeroProofStat("github-contributions", GITHUB_STAT_ORDER, async () => {
    const home = await orAbsent(readHome, absent);
    if (home.state !== "ready") return null;
    const layout = await orAbsent<HomepageLayout | null>(readLayout, null);
    return layout ? githubHeroStat(home, layout) : null;
  });
}
