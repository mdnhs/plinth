import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createDb } from "@/server/db/client";
import { resetTestDb } from "@/server/db/test-helpers";
import { FIGMA_LOGIN, FIGMA_TOTAL, figmaResponse } from "./support/figma-calendar";
import {
  configureGithub,
  githubDbNotReady,
  readSnapshotRow,
  testKeySource,
  writeSnapshot,
} from "./support/github-db";
import { SENTINEL_TOKEN, githubFetch, jsonResponse, textResponse } from "./support/github-fetch";

// The Next cache cannot run under Vitest. This stand-in memoises the public read until revalidateTag expires one of
// its tags (as SET-012), so "the next read shows the refresh" holds only if the refresh revalidated `github`.
const revalidated: string[] = [];
let memo: { tags: string[]; value: unknown } | undefined;
vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: (tag: string) => {
    revalidated.push(tag);
    if (memo?.tags.includes(tag)) memo = undefined;
  },
}));

const { refreshGithubSnapshot } = await import("../server/refresh");
const { readGithubHome } = await import("../server/home");
const { normaliseCalendar } = await import("../lib/calendar");

const notReady = await githubDbNotReady("GHB-004", {
  testUrl: process.env.TEST_DATABASE_URL,
  ci: Boolean(process.env.CI),
});

describe.skipIf(Boolean(notReady))(
  "refreshGithubSnapshot on the test database",
  { timeout: 30_000 },
  () => {
    const { db, pool } = createDb(process.env.TEST_DATABASE_URL as string);
    afterAll(async () => {
      await pool.end();
    });

    /** The cached `getGithubHome` as the stand-in sees it: tags `github` and `site-settings`. */
    async function cachedHome() {
      memo ??= { tags: ["github", "site-settings"], value: await readGithubHome({ db }) };
      return memo.value as Awaited<ReturnType<typeof readGithubHome>>;
    }

    const refresh = (trigger: "owner" | "cron" | "retry", fetch: typeof globalThis.fetch) =>
      refreshGithubSnapshot({ trigger }, { db, fetch, keySource: testKeySource });

    const figmaCalendar = () => normaliseCalendar(figmaResponse(), FIGMA_LOGIN);

    beforeEach(async () => {
      await resetTestDb();
      revalidated.length = 0;
      memo = undefined;
    });

    describe("storing the outcome", () => {
      it("[GHB-004] a success stores the calendar, clears errors and revalidates github so the next read is ready", async () => {
        await configureGithub(db, { username: FIGMA_LOGIN, token: SENTINEL_TOKEN });
        expect((await cachedHome()).state).toBe("pending");

        const fetch = githubFetch(jsonResponse(figmaResponse()));
        const result = await refresh("owner", fetch);
        expect(result).toMatchObject({ ok: true, total: FIGMA_TOTAL, warnings: [] });
        expect(fetch).toHaveBeenCalledTimes(1);

        const row = await readSnapshotRow(db);
        expect(row).toMatchObject({
          username: FIGMA_LOGIN,
          total: FIGMA_TOTAL,
          lastErrorCode: null,
          lastErrorAt: null,
          rateLimitResetAt: null,
        });
        expect(row!.calendar).toEqual(figmaCalendar());
        expect(row!.fetchedAt).toBeInstanceOf(Date);
        expect(row!.lastAttemptAt).toBeInstanceOf(Date);
        expect(result.ok && result.fetchedAt.getTime()).toBe(row!.fetchedAt!.getTime());
        expect(revalidated).toContain("github");

        const home = await cachedHome();
        expect(home).toMatchObject({ state: "ready", username: FIGMA_LOGIN, total: FIGMA_TOTAL });
      });

      it("[GHB-004] a failure keeps the stored calendar, records the code and does not revalidate", async () => {
        await configureGithub(db, { username: FIGMA_LOGIN, token: SENTINEL_TOKEN });
        await writeSnapshot(db, {
          username: FIGMA_LOGIN,
          calendar: figmaCalendar(),
          fetchedAgo: "30 hours",
        });
        const fetch = githubFetch(textResponse(`oops ${SENTINEL_TOKEN}`, { status: 502 }));

        expect(await refresh("cron", fetch)).toEqual({ ok: false, code: "github_unavailable" });
        const row = await readSnapshotRow(db);
        expect(row!.calendar).toEqual(figmaCalendar());
        expect(row!.total).toBe(FIGMA_TOTAL);
        expect(row!.lastErrorCode).toBe("github_unavailable");
        expect(row!.lastErrorAt).toBeInstanceOf(Date);
        expect(JSON.stringify(row)).not.toContain(SENTINEL_TOKEN);
        expect(revalidated).not.toContain("github");
      });

      it("[GHB-004] the first failure moves pending to error and revalidates; a second failure does not", async () => {
        await configureGithub(db, { username: FIGMA_LOGIN, token: SENTINEL_TOKEN });
        expect((await cachedHome()).state).toBe("pending");
        const fetch = githubFetch(jsonResponse({ message: "Bad credentials" }, { status: 401 }));

        expect(await refresh("owner", fetch)).toEqual({ ok: false, code: "bad_credentials" });
        expect(revalidated).toEqual(["github"]);
        expect((await cachedHome()).state).toBe("error");

        expect(await refresh("owner", fetch)).toEqual({ ok: false, code: "bad_credentials" });
        expect(revalidated).toEqual(["github"]);
      });

      it("[GHB-004] a rate limit records its reset and answers the seconds to wait", async () => {
        await configureGithub(db, { username: FIGMA_LOGIN, token: SENTINEL_TOKEN });
        const reset = Math.floor(Date.now() / 1000) + 900;
        const fetch = githubFetch(
          jsonResponse(
            { message: "API rate limit exceeded" },
            {
              status: 403,
              headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(reset) },
            },
          ),
        );
        const result = await refresh("owner", fetch);
        expect(result).toMatchObject({ ok: false, code: "rate_limited" });
        expect(!result.ok && "retryAfter" in result && result.retryAfter).toBeGreaterThan(800);
        expect((await readSnapshotRow(db))!.rateLimitResetAt!.getTime()).toBe(reset * 1000);
      });

      it("[GHB-004] no username or no token is not_configured with no request and no row", async () => {
        const fetch = githubFetch(jsonResponse(figmaResponse()));
        await configureGithub(db, { username: null, token: SENTINEL_TOKEN });
        expect(await refresh("owner", fetch)).toEqual({ ok: false, code: "not_configured" });
        await configureGithub(db, { username: FIGMA_LOGIN });
        await db.delete((await import("@/server/db/schema")).secret);
        expect(await refresh("owner", fetch)).toEqual({ ok: false, code: "not_configured" });
        expect(fetch).not.toHaveBeenCalled();
        expect(await readSnapshotRow(db)).toBeUndefined();
      });

      it("[GHB-004] a snapshot left for another login is replaced, never shown under the new handle", async () => {
        await configureGithub(db, { username: "octocat", token: SENTINEL_TOKEN });
        await writeSnapshot(db, { username: "someone-else", calendar: figmaCalendar() });
        const fetch = githubFetch(jsonResponse({ message: "down" }, { status: 503 }));
        expect(await refresh("owner", fetch)).toEqual({ ok: false, code: "github_unavailable" });
        const row = await readSnapshotRow(db);
        expect(row).toMatchObject({
          username: "octocat",
          calendar: null,
          total: null,
          fetchedAt: null,
        });
      });
    });

    describe("throttle and single flight", () => {
      it("[GHB-005] the daily job is a no-op while the last success is younger than 20 hours", async () => {
        await configureGithub(db, { username: FIGMA_LOGIN, token: SENTINEL_TOKEN });
        await writeSnapshot(db, {
          username: FIGMA_LOGIN,
          calendar: figmaCalendar(),
          fetchedAgo: "19 hours",
        });
        const fetch = githubFetch(jsonResponse(figmaResponse()));
        expect(await refresh("cron", fetch)).toEqual({ ok: false, code: "throttled" });
        expect(fetch).not.toHaveBeenCalled();

        await writeSnapshot(db, {
          username: FIGMA_LOGIN,
          calendar: figmaCalendar(),
          fetchedAgo: "21 hours",
        });
        expect(await refresh("cron", fetch)).toMatchObject({ ok: true });
        expect(fetch).toHaveBeenCalledTimes(1);
      });

      it("[GHB-005] the public Retry is a no-op while the last attempt is younger than 10 minutes", async () => {
        await configureGithub(db, { username: FIGMA_LOGIN, token: SENTINEL_TOKEN });
        await writeSnapshot(db, {
          username: FIGMA_LOGIN,
          attemptedAgo: "5 minutes",
          lastErrorCode: "network",
        });
        const fetch = githubFetch(jsonResponse(figmaResponse()));
        expect(await refresh("retry", fetch)).toEqual({ ok: false, code: "throttled" });
        expect(fetch).not.toHaveBeenCalled();

        await writeSnapshot(db, {
          username: FIGMA_LOGIN,
          attemptedAgo: "11 minutes",
          lastErrorCode: "network",
        });
        expect(await refresh("retry", fetch)).toMatchObject({ ok: true });
        expect(fetch).toHaveBeenCalledTimes(1);
      });

      it("[GHB-005] nothing runs before rate_limit_reset_at, the owner included", async () => {
        await configureGithub(db, { username: FIGMA_LOGIN, token: SENTINEL_TOKEN });
        await writeSnapshot(db, {
          username: FIGMA_LOGIN,
          calendar: figmaCalendar(),
          fetchedAgo: "30 hours",
          attemptedAgo: "1 hour",
          lastErrorCode: "rate_limited",
          rateLimitIn: "30 minutes",
        });
        const fetch = githubFetch(jsonResponse(figmaResponse()));
        for (const trigger of ["cron", "retry", "owner"] as const) {
          const result = await refresh(trigger, fetch);
          expect(result).toMatchObject({ ok: false, code: "rate_limited" });
          expect(!result.ok && "retryAfter" in result && result.retryAfter).toBeGreaterThan(1700);
        }
        expect(fetch).not.toHaveBeenCalled();
      });

      it("[GHB-005] the owner bypasses the age checks", async () => {
        await configureGithub(db, { username: FIGMA_LOGIN, token: SENTINEL_TOKEN });
        await writeSnapshot(db, {
          username: FIGMA_LOGIN,
          calendar: figmaCalendar(),
          fetchedAgo: "1 minute",
        });
        const fetch = githubFetch(jsonResponse(figmaResponse()));
        expect(await refresh("owner", fetch)).toMatchObject({ ok: true });
        expect(fetch).toHaveBeenCalledTimes(1);
      });

      it("[GHB-005] two parallel refreshes make one GitHub request", async () => {
        await configureGithub(db, { username: FIGMA_LOGIN, token: SENTINEL_TOKEN });
        for (const trigger of ["retry", "cron"] as const) {
          await writeSnapshot(db, {
            username: FIGMA_LOGIN,
            attemptedAgo: "2 days",
            lastErrorCode: "network",
          });
          const fetch = githubFetch(async () => {
            await new Promise((resolve) => setTimeout(resolve, 300));
            return jsonResponse(figmaResponse());
          });
          const results = await Promise.all([refresh(trigger, fetch), refresh(trigger, fetch)]);
          expect(fetch).toHaveBeenCalledTimes(1);
          expect(results.map((r) => (r.ok ? "ok" : r.code)).sort()).toEqual(["ok", "throttled"]);
        }
      });
    });

    describe("an unreadable token", () => {
      it("[GHB-023] a token that cannot be decrypted is token_unreadable, with no request and the snapshot kept", async () => {
        await configureGithub(db, { username: FIGMA_LOGIN, token: SENTINEL_TOKEN });
        await writeSnapshot(db, {
          username: FIGMA_LOGIN,
          calendar: figmaCalendar(),
          fetchedAgo: "30 hours",
        });
        const fetch = githubFetch(jsonResponse(figmaResponse()));
        const result = await refreshGithubSnapshot(
          { trigger: "owner" },
          { db, fetch, keySource: () => "rotated".repeat(8) },
        );
        expect(result).toEqual({ ok: false, code: "token_unreadable" });
        expect(fetch).not.toHaveBeenCalled();
        const row = await readSnapshotRow(db);
        expect(row!.calendar).toEqual(figmaCalendar());
        expect((await readGithubHome({ db })).state).toBe("ready");
      });

      it("[GHB-023] with no calendar yet it records token_unreadable and revalidates, so the home is absent; a recorded failure is kept", async () => {
        const rotated = { db, keySource: () => "rotated".repeat(8) };
        await configureGithub(db, { username: FIGMA_LOGIN, token: SENTINEL_TOKEN });
        expect((await cachedHome()).state).toBe("pending");
        const fetch = githubFetch(jsonResponse(figmaResponse()));
        expect(await refreshGithubSnapshot({ trigger: "cron" }, { ...rotated, fetch })).toEqual({
          ok: false,
          code: "token_unreadable",
        });
        expect(fetch).not.toHaveBeenCalled();
        expect(revalidated).toContain("github");
        expect((await readSnapshotRow(db))!.lastErrorCode).toBe("token_unreadable");
        // OD-269 amended: never a loading frame that nothing can resolve.
        expect(await cachedHome()).toEqual({ state: "absent" });

        // An earlier failure stays (the error frame keeps its Retry and link); nothing is revalidated.
        await writeSnapshot(db, {
          username: FIGMA_LOGIN,
          attemptedAgo: "1 hour",
          lastErrorCode: "bad_credentials",
        });
        revalidated.length = 0;
        expect(await refreshGithubSnapshot({ trigger: "retry" }, { ...rotated, fetch })).toEqual({
          ok: false,
          code: "token_unreadable",
        });
        expect((await readSnapshotRow(db))!.lastErrorCode).toBe("bad_credentials");
        expect(revalidated).toEqual([]);
        expect((await readGithubHome({ db })).state).toBe("error");
      });
    });
  },
);
