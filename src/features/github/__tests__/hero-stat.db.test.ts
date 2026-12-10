import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { resetTestDb } from "@/server/db/test-helpers";
import { FIGMA_LOGIN, figmaResponse } from "./support/figma-calendar";
import { configureGithub, githubDbNotReady, testKeySource } from "./support/github-db";
import { SENTINEL_TOKEN, githubFetch, jsonResponse } from "./support/github-fetch";

// The Next cache cannot run under Vitest. This stand-in memoises `getHeroProofStats()` with the tags its entry
// carries in Next: its own `profile`, plus the tags of the cached reads the GitHub provider makes inside it
// (`github` and `site-settings` from getGithubHome, `homepage-layout` from the layout). revalidateTag drops it, so
// "the next request shows the new stat" holds only if the write revalidated one of them.
const revalidated: string[] = [];
let memo: { tags: string[]; value: unknown } | undefined;
vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: (tag: string) => {
    revalidated.push(tag);
    if (memo?.tags.includes(tag)) memo = undefined;
  },
  revalidatePath: () => {},
}));

// The providers' default reads fall back to `getDb()`: the test database, never `.env.local`.
vi.mock("@/server/db/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/db/client")>();
  let db: ReturnType<typeof actual.createDb> | undefined;
  return {
    ...actual,
    getDb: () => {
      db ??= actual.createDb(process.env.TEST_DATABASE_URL!);
      return db.db;
    },
  };
});

const notReady = await githubDbNotReady("GHB-081", {
  testUrl: process.env.TEST_DATABASE_URL,
  ci: Boolean(process.env.CI),
});

const { getDb } = await import("@/server/db/client");
// The barrel registers the GitHub hooks with their default (cached) reads.
await import("../index");
const { getHeroProofStats, registerHeroProofStat } = await import("@/features/profile");
const { updateSiteSettings, readSiteSettings } = await import("@/features/site-settings");
const { refreshGithubSnapshot } = await import("../server/refresh");

describe.skipIf(Boolean(notReady))(
  "the hero stat follows the snapshot",
  { timeout: 60_000 },
  () => {
    const db = getDb();

    /** `getHeroProofStats()` as the memoised stand-in serves it. */
    async function heroStats() {
      memo ??= {
        tags: ["profile", "github", "site-settings", "homepage-layout"],
        value: await getHeroProofStats(),
      };
      return memo.value as Awaited<ReturnType<typeof getHeroProofStats>>;
    }

    beforeEach(async () => {
      await resetTestDb();
      revalidated.length = 0;
      memo = undefined;
      // The other slices' stats at their real orders (Experience 1 and 2, Projects 4), as fixed stand-ins.
      registerHeroProofStat("experience-years", 1, async () => ({
        value: "4 yrs",
        label: "building for the web",
      }));
      registerHeroProofStat("experience-companies", 2, async () => ({
        value: "3",
        label: "product companies",
      }));
      registerHeroProofStat("projects", 4, async () => ({ value: "12", label: "case studies" }));
    });

    afterAll(async () => {
      await (db.$client as import("pg").Pool).end().catch(() => {});
    });

    it("[GHB-081] a refresh puts the stat third, between Experience and Projects, on the next request", async () => {
      await configureGithub(db, { username: FIGMA_LOGIN, token: SENTINEL_TOKEN });
      // Pending: no stat yet.
      expect((await heroStats()).map((s) => s.value)).toEqual(["4 yrs", "3", "12"]);

      const fetch = githubFetch(jsonResponse(figmaResponse()));
      const result = await refreshGithubSnapshot(
        { trigger: "owner" },
        { db, fetch, keySource: testKeySource },
      );
      expect(result.ok).toBe(true);

      expect(await heroStats()).toEqual([
        { value: "4 yrs", label: "building for the web" },
        { value: "3", label: "product companies" },
        { value: "1,045", label: "GitHub contributions this year" },
        { value: "12", label: "case studies" },
      ]);
    });

    it("[GHB-081] a settings save that removes the username hides the stat on the next request", async () => {
      await configureGithub(db, { username: FIGMA_LOGIN, token: SENTINEL_TOKEN });
      await refreshGithubSnapshot(
        { trigger: "owner" },
        { db, fetch: githubFetch(jsonResponse(figmaResponse())), keySource: testKeySource },
      );
      expect((await heroStats()).map((s) => s.value)).toContain("1,045");

      const { version } = await readSiteSettings(db);
      await updateSiteSettings({ github: { username: null }, version }, { db });
      expect((await heroStats()).map((s) => s.value)).toEqual(["4 yrs", "3", "12"]);
    });
  },
);
