import { sql } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDb, type Db } from "@/server/db/client";
import { resetTestDb } from "@/server/db/test-helpers";
import { FIGMA_LOGIN, FIGMA_TOTAL, figmaResponse } from "./support/figma-calendar";
import {
  configureGithub,
  githubDbNotReady,
  testKeySource,
  writeSnapshot,
} from "./support/github-db";
import { SENTINEL_TOKEN, forbiddenFetch, githubFetch, textResponse } from "./support/github-fetch";

const cacheCalls: { tags: string[][]; life: unknown[] } = { tags: [], life: [] };
vi.mock("next/cache", () => ({
  cacheTag: (...tags: string[]) => cacheCalls.tags.push(tags),
  cacheLife: (life: unknown) => cacheCalls.life.push(life),
  revalidateTag: () => {},
}));
// The cached read uses `getDb()`; here it is the test branch (never `.env.local`).
vi.mock("@/server/db/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/db/client")>();
  let instance: ReturnType<typeof actual.createDb> | undefined;
  return {
    ...actual,
    getDb: () => {
      instance ??= actual.createDb(process.env.TEST_DATABASE_URL!);
      return instance.db;
    },
  };
});

const { getGithubHome, readGithubHome } = await import("../server/home");
const { refreshGithubSnapshot } = await import("../server/refresh");
const { normaliseCalendar } = await import("../lib/calendar");

const notReady = await githubDbNotReady("GHB-003", {
  testUrl: process.env.TEST_DATABASE_URL,
  ci: Boolean(process.env.CI),
});

describe.skipIf(Boolean(notReady))(
  "the public GitHub view on the test database",
  { timeout: 30_000 },
  () => {
    const { db, pool } = createDb(process.env.TEST_DATABASE_URL as string);
    afterAll(async () => {
      await pool.end();
    });

    const calendar = () => normaliseCalendar(figmaResponse(), FIGMA_LOGIN);
    const profileUrl = `https://github.com/${FIGMA_LOGIN}`;
    let fetch: ReturnType<typeof forbiddenFetch>;

    beforeEach(async () => {
      await resetTestDb();
      cacheCalls.tags.length = 0;
      cacheCalls.life.length = 0;
      // Reading the view never calls GitHub (GHB-003, GHB-069): any fetch fails the test below.
      fetch = forbiddenFetch();
      vi.stubGlobal("fetch", fetch);
    });
    afterEach(() => {
      expect(fetch).not.toHaveBeenCalled();
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    });

    it("[GHB-003] no username is absent", async () => {
      await configureGithub(db, { username: null });
      await writeSnapshot(db, { username: FIGMA_LOGIN, calendar: calendar() });
      expect(await readGithubHome({ db })).toEqual({ state: "absent" });
    });

    it("[GHB-003] a username and a stored token without a snapshot is pending", async () => {
      await configureGithub(db, { username: FIGMA_LOGIN, token: SENTINEL_TOKEN });
      expect(await readGithubHome({ db })).toEqual({
        state: "pending",
        username: FIGMA_LOGIN,
        profileUrl,
      });
    });

    it("[GHB-003] a snapshot row without a calendar or a failure is pending", async () => {
      await configureGithub(db, { username: FIGMA_LOGIN, token: SENTINEL_TOKEN });
      await writeSnapshot(db, { username: FIGMA_LOGIN, attemptedAgo: "1 second" });
      expect((await readGithubHome({ db })).state).toBe("pending");
    });

    it("[GHB-003] no token stored and no calendar is absent, never a loading frame (OD-269 amended)", async () => {
      // A username saved before the token: nothing can ever fill the section, so it stays hidden.
      await configureGithub(db, { username: FIGMA_LOGIN });
      expect(await readGithubHome({ db })).toEqual({ state: "absent" });
      await writeSnapshot(db, { username: FIGMA_LOGIN, attemptedAgo: "1 second" });
      expect(await readGithubHome({ db })).toEqual({ state: "absent" });
      await writeSnapshot(db, {
        username: FIGMA_LOGIN,
        attemptedAgo: "1 minute",
        lastErrorCode: "bad_credentials",
      });
      expect(await readGithubHome({ db })).toEqual({ state: "absent" });
      // A stored calendar is still shown after the token was removed (GHB-043: the heatmap keeps the last data).
      await writeSnapshot(db, {
        username: FIGMA_LOGIN,
        calendar: calendar(),
        fetchedAgo: "2 hours",
      });
      expect((await readGithubHome({ db })).state).toBe("ready");
    });

    it("[GHB-003] an unreadable token recorded with no calendar is absent (OD-269 amended)", async () => {
      await configureGithub(db, { username: FIGMA_LOGIN, token: SENTINEL_TOKEN });
      await writeSnapshot(db, {
        username: FIGMA_LOGIN,
        attemptedAgo: "1 minute",
        lastErrorCode: "token_unreadable",
      });
      expect(await readGithubHome({ db })).toEqual({ state: "absent" });
    });

    it("[GHB-003] no calendar and a recorded failure is error, without the code", async () => {
      await configureGithub(db, { username: FIGMA_LOGIN, token: SENTINEL_TOKEN });
      await writeSnapshot(db, {
        username: FIGMA_LOGIN,
        attemptedAgo: "1 minute",
        lastErrorCode: "bad_credentials",
      });
      const view = await readGithubHome({ db });
      expect(view).toEqual({ state: "error", username: FIGMA_LOGIN, profileUrl });
      expect(JSON.stringify(view)).not.toContain("bad_credentials");
    });

    it("[GHB-003] a stored calendar for the current username is ready", async () => {
      await configureGithub(db, { username: FIGMA_LOGIN });
      await writeSnapshot(db, {
        username: FIGMA_LOGIN,
        calendar: calendar(),
        fetchedAgo: "2 hours",
      });
      const view = await readGithubHome({ db });
      expect(view).toMatchObject({
        state: "ready",
        username: FIGMA_LOGIN,
        profileUrl,
        total: FIGMA_TOTAL,
      });
      expect(view.state === "ready" && view.calendar).toEqual(calendar());
      expect(view.state === "ready" && new Date(view.fetchedAt).toISOString()).toBe(
        view.state === "ready" && view.fetchedAt,
      );
    });

    it("[GHB-003] a snapshot of another username is ignored; a case-only difference is the same account", async () => {
      await configureGithub(db, { username: "octocat", token: SENTINEL_TOKEN });
      await writeSnapshot(db, { username: FIGMA_LOGIN, calendar: calendar() });
      expect(await readGithubHome({ db })).toEqual({
        state: "pending",
        username: "octocat",
        profileUrl: "https://github.com/octocat",
      });

      await configureGithub(db, { username: "AlexRivera" });
      expect((await readGithubHome({ db })).state).toBe("ready");
    });

    it("[GHB-003] a missing table is absent and logged without details", async () => {
      await configureGithub(db, { username: FIGMA_LOGIN });
      const error = vi.spyOn(console, "error").mockImplementation(() => {});
      const rollback = new Error("rollback");
      let view: unknown;
      await db
        .transaction(async (tx) => {
          await tx.execute(sql`drop table github_snapshot`);
          view = await readGithubHome({ db: tx as unknown as Db });
          throw rollback;
        })
        .catch((caught) => {
          if (caught !== rollback) throw caught;
        });
      expect(view).toEqual({ state: "absent" });
      expect(error).toHaveBeenCalledWith("github home read failed");
      expect(error.mock.calls.flat().join(" ")).not.toMatch(/github_snapshot|relation/);
    });

    it("[GHB-003] getGithubHome is the cached read tagged github and site-settings, kept for max", async () => {
      await configureGithub(db, { username: FIGMA_LOGIN });
      await writeSnapshot(db, { username: FIGMA_LOGIN, calendar: calendar() });
      expect(await getGithubHome()).toMatchObject({ state: "ready", total: FIGMA_TOTAL });
      expect(cacheCalls.tags).toEqual([["github", "site-settings"]]);
      expect(cacheCalls.life).toEqual(["max"]);
    });

    it("[GHB-068] a failed refresh leaves the ready view unchanged", async () => {
      await configureGithub(db, { username: FIGMA_LOGIN, token: SENTINEL_TOKEN });
      await writeSnapshot(db, {
        username: FIGMA_LOGIN,
        calendar: calendar(),
        fetchedAgo: "30 hours",
      });
      const before = await readGithubHome({ db });
      expect(before.state).toBe("ready");

      const failing = githubFetch(textResponse("down", { status: 503 }));
      const result = await refreshGithubSnapshot(
        { trigger: "cron" },
        { db, fetch: failing, keySource: testKeySource },
      );
      expect(result).toEqual({ ok: false, code: "github_unavailable" });
      expect(failing).toHaveBeenCalledTimes(1);
      expect(await readGithubHome({ db })).toEqual(before);
    });
  },
);
