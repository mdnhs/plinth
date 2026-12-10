import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import type { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createAuth } from "@/features/auth";
import { createTestOwner, randomIp, signInTestOwner } from "@/features/auth/testing";
import { createContactCrypto } from "@/features/messages";
import { resetTestDb } from "@/server/db/test-helpers";
import { FIGMA_LOGIN, FIGMA_TOTAL, figmaResponse } from "./support/figma-calendar";
import {
  configureGithub,
  githubDbNotReady,
  readSnapshotRow,
  testKeySource,
  writeSnapshot,
} from "./support/github-db";
import {
  SENTINEL_TOKEN,
  forbiddenFetch,
  githubFetch,
  jsonResponse,
  textResponse,
} from "./support/github-fetch";

// The Next cache cannot run under Vitest. This stand-in memoises the public read until revalidateTag expires one of
// its tags (as SET-012), so "the next read shows the save" holds only if the route revalidated the right tag.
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

// Anything that falls back to `getDb()` reaches the test database, never `.env.local`.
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

const notReady = await githubDbNotReady("GHB-030", {
  testUrl: process.env.TEST_DATABASE_URL,
  ci: Boolean(process.env.CI),
});

const { getDb } = await import("@/server/db/client");
const { createApp } = await import("@/server/app");
const { readGithubHome } = await import("../server/home");
const { secret, siteSettings } = await import("@/server/db/schema");
const { saveSecret } = await import("@/server/secrets-store");

const BASE = "http://localhost:3000";
const OTHER_LOGIN = "octo-cat";

type View = {
  username: string | null;
  version: number;
  token: { configured: boolean; updatedAt: string | null; unreadable: boolean };
  sync: {
    state: string;
    fetchedAt: string | null;
    total: number | null;
    lastError: { code: string; at: string | null } | null;
    rateLimitResetAt: string | null;
  };
  refresh?: { ok: boolean; code?: string; warnings: string[] } | null;
};
type ErrorBody = { error: { code: string; issues?: { path: string[]; message: string }[] } };

describe.skipIf(Boolean(notReady))(
  "GitHub API routes on the test branch",
  { timeout: 60_000 },
  () => {
    const db = getDb();
    const auth = createAuth({
      db,
      secret: randomBytes(32).toString("hex"),
      baseURL: BASE,
      trustedOrigins: [BASE],
      production: false,
    });
    // Each test sets the fetch its GitHub calls see; the default fails the test if anything calls it.
    let fetchImpl: typeof fetch = forbiddenFetch();
    const crypto = createContactCrypto("github-routes-db-secret-0123456789abcdef");
    const app = createApp({
      auth: () => auth,
      settings: { db: () => db, keySource: testKeySource },
      github: {
        db: () => db,
        keySource: testKeySource,
        fetch: (...args) => fetchImpl(...args),
        siteUrl: () => BASE,
        hashClientKey: crypto.hashClientKey,
      },
    });

    let headers: Record<string, string>;
    let ip: string;
    const call = (method: string, path: string, body?: unknown, extra = headers) =>
      app.request(`${BASE}/api${path}`, {
        method,
        headers: extra,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    const json = async <T = View>(res: Response) => (await res.json()) as T;
    const errorOf = async (res: Response) => (await json<ErrorBody>(res)).error;
    const publicHeaders = () => ({ Origin: BASE, "x-forwarded-for": ip });
    const settingsVersion = async () =>
      (await db.select({ version: siteSettings.version }).from(siteSettings))[0]?.version ?? 0;
    const tokenRow = async () =>
      (await db.select().from(secret).where(eq(secret.key, "github.token")))[0];

    /** The cached `getGithubHome` as the stand-in sees it: tags `github` and `site-settings`. */
    async function cachedHome() {
      memo ??= { tags: ["github", "site-settings"], value: await readGithubHome({ db }) };
      return memo.value as Awaited<ReturnType<typeof readGithubHome>>;
    }

    const figmaCalendar = async () => {
      const { normaliseCalendar } = await import("../lib/calendar");
      return normaliseCalendar(figmaResponse(), FIGMA_LOGIN);
    };

    beforeEach(async () => {
      await resetTestDb();
      revalidated.length = 0;
      memo = undefined;
      fetchImpl = forbiddenFetch();
      ip = randomIp();
      const owner = await createTestOwner(auth);
      headers = {
        Cookie: await signInTestOwner(auth, owner),
        Origin: BASE,
        "Content-Type": "application/json",
        "x-forwarded-for": ip,
      };
    });

    afterAll(async () => {
      await (db.$client as Pool).end().catch(() => {});
    });

    describe("GET /api/admin/github", () => {
      it("[GHB-030] answers the username, version, write-only token status and the last sync, no-store", async () => {
        await configureGithub(db, { username: FIGMA_LOGIN, token: SENTINEL_TOKEN });
        await writeSnapshot(db, { username: FIGMA_LOGIN, calendar: await figmaCalendar() });

        const res = await call("GET", "/admin/github");
        expect(res.status).toBe(200);
        expect(res.headers.get("cache-control")).toBe("no-store");
        const body = await json(res);
        expect(Object.keys(body).sort()).toEqual(["sync", "token", "username", "version"]);
        expect(body).toMatchObject({
          username: FIGMA_LOGIN,
          version: await settingsVersion(),
          token: { configured: true, unreadable: false },
          sync: { state: "ready", total: FIGMA_TOTAL, lastError: null, rateLimitResetAt: null },
        });
        expect(Object.keys(body.token).sort()).toEqual(["configured", "unreadable", "updatedAt"]);
        expect(Date.parse(body.token.updatedAt!)).not.toBeNaN();
        expect(Date.parse(body.sync.fetchedAt!)).not.toBeNaN();
      });

      it("[GHB-030] with nothing saved the status is absent and not configured", async () => {
        const body = await json(await call("GET", "/admin/github"));
        expect(body).toEqual({
          username: null,
          version: 0,
          token: { configured: false, updatedAt: null, unreadable: false },
          sync: {
            state: "absent",
            fetchedAt: null,
            total: null,
            lastError: null,
            rateLimitResetAt: null,
          },
        });
      });

      it("[GHB-030] a failed last attempt without a calendar is the error state with its code and time", async () => {
        await configureGithub(db, { username: FIGMA_LOGIN, token: SENTINEL_TOKEN });
        await writeSnapshot(db, {
          username: FIGMA_LOGIN,
          lastErrorCode: "bad_credentials",
          attemptedAgo: "1 hour",
        });
        const body = await json(await call("GET", "/admin/github"));
        expect(body.sync).toMatchObject({ state: "error", fetchedAt: null, total: null });
        expect(body.sync.lastError?.code).toBe("bad_credentials");
        expect(Date.parse(body.sync.lastError!.at!)).not.toBeNaN();
      });

      it("[GHB-023] a token that cannot be decrypted is reported unreadable, and Test connection answers token_unreadable", async () => {
        await configureGithub(db, { username: FIGMA_LOGIN });
        // Stored under another key source, as after a BETTER_AUTH_SECRET rotation.
        await saveSecret("github.token", SENTINEL_TOKEN, { db, keySource: () => "h".repeat(40) });
        await writeSnapshot(db, { username: FIGMA_LOGIN, calendar: await figmaCalendar() });

        const status = await json(await call("GET", "/admin/github"));
        expect(status.token).toMatchObject({ configured: true, unreadable: true });
        // Public pages keep the last snapshot.
        expect(status.sync.state).toBe("ready");

        const test = await call("POST", "/admin/github/test");
        expect(test.status).toBe(200);
        expect(await json(test)).toEqual({ ok: false, code: "token_unreadable" });
        expect((await readGithubHome({ db })).state).toBe("ready");
      });
    });

    describe("PUT /api/admin/github", () => {
      it("[GHB-031] invalid fields answer 400 with field paths only, and nothing is written", async () => {
        await configureGithub(db, { username: FIGMA_LOGIN });
        const version = await settingsVersion();
        const res = await call("PUT", "/admin/github", {
          username: "not a user!",
          token: "short token",
          version,
        });
        expect(res.status).toBe(400);
        const text = await res.text();
        expect(text).not.toContain("short token");
        const error = (JSON.parse(text) as ErrorBody).error;
        expect(error.code).toBe("validation_failed");
        // The token field's name is never echoed (validate redacts secret segments).
        expect([...new Set(error.issues!.map((issue) => issue.path.join(".")))]).toEqual([
          "username",
          "[redacted]",
        ]);

        const extra = await call("PUT", "/admin/github", {
          username: FIGMA_LOGIN,
          version,
          url: "x",
        });
        expect(extra.status).toBe(400);
        expect(await settingsVersion()).toBe(version);
        expect(await tokenRow()).toBeUndefined();
      });

      it("[GHB-031] a token with whitespace inside is refused; surrounding spaces are trimmed", async () => {
        await configureGithub(db, { username: FIGMA_LOGIN });
        const version = await settingsVersion();
        const inner = await call("PUT", "/admin/github", {
          username: FIGMA_LOGIN,
          token: "github_pat_ abcdefghijklmnopqrstuvwxyz",
          version,
        });
        expect(inner.status).toBe(400);

        fetchImpl = githubFetch(jsonResponse(figmaResponse()));
        const trimmed = await call("PUT", "/admin/github", {
          username: FIGMA_LOGIN,
          token: `  ${SENTINEL_TOKEN}  `,
          version,
        });
        expect(trimmed.status).toBe(200);
        const sent = vi.mocked(fetchImpl).mock.calls[0]![1]!.headers as Record<string, string>;
        expect(new Headers(sent).get("authorization")).toBe(`bearer ${SENTINEL_TOKEN}`);
      });

      it("[GHB-031] a body over 8 KB is 413 before it is parsed", async () => {
        const res = await call("PUT", "/admin/github", {
          username: FIGMA_LOGIN,
          token: "x".repeat(9 * 1024),
          version: 0,
        });
        expect(res.status).toBe(413);
        expect((await errorOf(res)).code).toBe("payload_too_large");
      });

      it("[GHB-031] a stale version is 409 version_conflict and writes neither the username nor the token", async () => {
        await configureGithub(db, { username: FIGMA_LOGIN });
        const version = await settingsVersion();
        const res = await call("PUT", "/admin/github", {
          username: OTHER_LOGIN,
          token: SENTINEL_TOKEN,
          version: version + 5,
        });
        expect(res.status).toBe(409);
        expect((await errorOf(res)).code).toBe("version_conflict");
        const [row] = await db.select().from(siteSettings);
        expect(row).toMatchObject({ githubUsername: FIGMA_LOGIN, version });
        expect(await tokenRow()).toBeUndefined();
      });

      it("[GHB-031] a valid save stores the username and the encrypted token and answers the status with refresh", async () => {
        await configureGithub(db, { username: null });
        const version = await settingsVersion();
        fetchImpl = githubFetch(jsonResponse(figmaResponse()));

        const res = await call("PUT", "/admin/github", {
          username: FIGMA_LOGIN,
          token: SENTINEL_TOKEN,
          version,
        });
        expect(res.status).toBe(200);
        expect(res.headers.get("cache-control")).toBe("no-store");
        const body = await json(res);
        expect(body).toMatchObject({
          username: FIGMA_LOGIN,
          version: version + 1,
          token: { configured: true, unreadable: false },
          sync: { state: "ready", total: FIGMA_TOTAL },
          refresh: { ok: true, warnings: [] },
        });
        const stored = await tokenRow();
        expect(stored).toBeDefined();
        expect(stored!.ciphertext.toString("utf8")).not.toContain(SENTINEL_TOKEN);
        expect((await db.select().from(siteSettings))[0]!.githubUsername).toBe(FIGMA_LOGIN);
      });

      it("[GHB-031] removing the username with version 0 creates the settings row", async () => {
        const res = await call("PUT", "/admin/github", { username: null, version: 0 });
        expect(res.status).toBe(200);
        expect(await json(res)).toMatchObject({ username: null, version: 1, refresh: null });
      });
    });

    describe("save refresh and revalidation", () => {
      it("[GHB-006] a changed username awaits one refresh, then revalidates github and site-settings so the next read shows it", async () => {
        await configureGithub(db, { username: OTHER_LOGIN, token: SENTINEL_TOKEN });
        expect((await cachedHome()).state).toBe("pending");
        const fetch = githubFetch(jsonResponse(figmaResponse()));
        fetchImpl = fetch;

        const res = await call("PUT", "/admin/github", {
          username: FIGMA_LOGIN,
          version: await settingsVersion(),
        });
        expect(res.status).toBe(200);
        expect((await json(res)).refresh).toEqual({ ok: true, warnings: [] });
        expect(fetch).toHaveBeenCalledTimes(1);
        // The last revalidation runs after the refresh, before the answer.
        expect(revalidated.slice(-2).sort()).toEqual(["github", "site-settings"]);
        expect(await cachedHome()).toMatchObject({
          state: "ready",
          username: FIGMA_LOGIN,
          total: FIGMA_TOTAL,
        });
      });

      it("[GHB-006] a new token with the same username refreshes once", async () => {
        await configureGithub(db, { username: FIGMA_LOGIN });
        const fetch = githubFetch(jsonResponse(figmaResponse()));
        fetchImpl = fetch;
        const res = await call("PUT", "/admin/github", {
          username: FIGMA_LOGIN,
          token: SENTINEL_TOKEN,
          version: await settingsVersion(),
        });
        expect((await json(res)).refresh).toEqual({ ok: true, warnings: [] });
        expect(fetch).toHaveBeenCalledTimes(1);
      });

      it("[GHB-006] a save that changes nothing GitHub-related makes no request", async () => {
        await configureGithub(db, { username: FIGMA_LOGIN, token: SENTINEL_TOKEN });
        await writeSnapshot(db, { username: FIGMA_LOGIN, calendar: await figmaCalendar() });
        const fetch = forbiddenFetch();
        fetchImpl = fetch;
        const res = await call("PUT", "/admin/github", {
          username: FIGMA_LOGIN,
          version: await settingsVersion(),
        });
        expect(res.status).toBe(200);
        expect(await json(res)).toMatchObject({ refresh: null, sync: { state: "ready" } });
        expect(fetch).not.toHaveBeenCalled();
      });

      it("[GHB-006] a GitHub failure during the save is answered as a code and keeps the settings", async () => {
        await configureGithub(db, { username: OTHER_LOGIN });
        fetchImpl = githubFetch(textResponse(`Bad credentials ${SENTINEL_TOKEN}`, { status: 401 }));
        const res = await call("PUT", "/admin/github", {
          username: FIGMA_LOGIN,
          token: SENTINEL_TOKEN,
          version: await settingsVersion(),
        });
        expect(res.status).toBe(200);
        const body = await json(res);
        expect(body.refresh).toEqual({ ok: false, code: "bad_credentials", warnings: [] });
        expect(body.sync.state).toBe("error");
        expect(body.username).toBe(FIGMA_LOGIN);
      });
    });

    describe("username change, removal and token removal", () => {
      it("[GHB-007] a username change deletes the old snapshot; with no token stored the section is then hidden, not pending", async () => {
        await configureGithub(db, { username: OTHER_LOGIN });
        await writeSnapshot(db, { username: OTHER_LOGIN, calendar: await figmaCalendar() });
        expect((await cachedHome()).state).toBe("ready");

        // No token stored: the refresh is not_configured and makes no request.
        const res = await call("PUT", "/admin/github", {
          username: FIGMA_LOGIN,
          version: await settingsVersion(),
        });
        expect(res.status).toBe(200);
        expect((await json(res)).refresh).toEqual({
          ok: false,
          code: "not_configured",
          warnings: [],
        });
        expect(await readSnapshotRow(db)).toBeUndefined();
        // The old calendar is gone, and nothing can fetch the new one: hidden, never a lasting loading frame (OD-269).
        expect(await cachedHome()).toEqual({ state: "absent" });
      });

      it("[GHB-007] the snapshot delete is in the settings transaction: a stale save keeps it", async () => {
        await configureGithub(db, { username: OTHER_LOGIN });
        await writeSnapshot(db, { username: OTHER_LOGIN, calendar: await figmaCalendar() });
        const res = await call("PUT", "/admin/github", {
          username: FIGMA_LOGIN,
          version: (await settingsVersion()) + 1,
        });
        expect(res.status).toBe(409);
        expect((await readSnapshotRow(db))?.username).toBe(OTHER_LOGIN);
      });

      it("[GHB-007] a case-only change keeps the snapshot", async () => {
        await configureGithub(db, { username: FIGMA_LOGIN });
        await writeSnapshot(db, { username: FIGMA_LOGIN, calendar: await figmaCalendar() });
        const res = await call("PUT", "/admin/github", {
          username: "AlexRivera",
          version: await settingsVersion(),
        });
        expect(res.status).toBe(200);
        expect((await readSnapshotRow(db))?.username).toBe(FIGMA_LOGIN);
        expect((await readGithubHome({ db })).state).toBe("ready");
      });

      it("[GHB-007] removing the username deletes the snapshot and makes the section absent", async () => {
        await configureGithub(db, { username: FIGMA_LOGIN, token: SENTINEL_TOKEN });
        await writeSnapshot(db, { username: FIGMA_LOGIN, calendar: await figmaCalendar() });
        expect((await cachedHome()).state).toBe("ready");
        const res = await call("PUT", "/admin/github", {
          username: null,
          version: await settingsVersion(),
        });
        expect(res.status).toBe(200);
        expect(await json(res)).toMatchObject({
          username: null,
          refresh: null,
          sync: { state: "absent" },
        });
        expect(await readSnapshotRow(db)).toBeUndefined();
        expect((await cachedHome()).state).toBe("absent");
      });

      it("[GHB-007] removing the token keeps the snapshot and the admin shows not configured", async () => {
        await configureGithub(db, { username: FIGMA_LOGIN, token: SENTINEL_TOKEN });
        await writeSnapshot(db, { username: FIGMA_LOGIN, calendar: await figmaCalendar() });
        const res = await call("DELETE", "/admin/github/token");
        expect(res.status).toBe(200);
        expect((await json(res)).token).toEqual({
          configured: false,
          updatedAt: null,
          unreadable: false,
        });
        expect((await readSnapshotRow(db))?.total).toBe(FIGMA_TOTAL);
        expect((await readGithubHome({ db })).state).toBe("ready");
      });
    });

    describe("DELETE /api/admin/github/token", () => {
      it("[GHB-032] deletes the secret, keeps the snapshot, revalidates github and answers the status", async () => {
        await configureGithub(db, { username: FIGMA_LOGIN, token: SENTINEL_TOKEN });
        await writeSnapshot(db, { username: FIGMA_LOGIN, calendar: await figmaCalendar() });
        const res = await call("DELETE", "/admin/github/token");
        expect(res.status).toBe(200);
        expect(res.headers.get("cache-control")).toBe("no-store");
        expect(await tokenRow()).toBeUndefined();
        expect(revalidated).toContain("github");
        expect(await json(res)).toMatchObject({
          username: FIGMA_LOGIN,
          token: { configured: false, updatedAt: null, unreadable: false },
          sync: { state: "ready", total: FIGMA_TOTAL },
        });
      });

      it("[GHB-032] the write needs a trusted Origin", async () => {
        await configureGithub(db, { username: FIGMA_LOGIN, token: SENTINEL_TOKEN });
        const res = await call("DELETE", "/admin/github/token", undefined, {
          ...headers,
          Origin: "https://evil.example",
        });
        expect(res.status).toBe(403);
        expect(await tokenRow()).toBeDefined();
      });
    });

    describe("POST /api/admin/github/test", () => {
      it("[GHB-033] a success answers ok, total, fetchedAt and warnings and stores the snapshot", async () => {
        await configureGithub(db, { username: FIGMA_LOGIN, token: SENTINEL_TOKEN });
        // An owner action bypasses the age throttle: a fresh snapshot still refreshes.
        await writeSnapshot(db, {
          username: FIGMA_LOGIN,
          calendar: await figmaCalendar(),
          fetchedAgo: "1 minute",
        });
        fetchImpl = githubFetch(jsonResponse(figmaResponse()));
        const res = await call("POST", "/admin/github/test");
        expect(res.status).toBe(200);
        expect(res.headers.get("cache-control")).toBe("no-store");
        const body = await json<{
          ok: boolean;
          total: number;
          fetchedAt: string;
          warnings: string[];
        }>(res);
        expect(Object.keys(body).sort()).toEqual(["fetchedAt", "ok", "total", "warnings"]);
        expect(body).toMatchObject({ ok: true, total: FIGMA_TOTAL, warnings: [] });
        expect((await readSnapshotRow(db))!.fetchedAt!.toISOString()).toBe(body.fetchedAt);
      });

      it("[GHB-033] a failure answers only the code, a rate limit also retryAfter", async () => {
        await configureGithub(db, { username: FIGMA_LOGIN, token: SENTINEL_TOKEN });
        fetchImpl = githubFetch(
          jsonResponse({ message: `Bad credentials ${SENTINEL_TOKEN}` }, { status: 401 }),
        );
        expect(await json(await call("POST", "/admin/github/test"))).toEqual({
          ok: false,
          code: "bad_credentials",
        });

        fetchImpl = githubFetch(
          jsonResponse(
            { message: "secondary rate limit" },
            { status: 403, headers: { "retry-after": "120" } },
          ),
        );
        const limited = await json<{ ok: boolean; code: string; retryAfter: number }>(
          await call("POST", "/admin/github/test"),
        );
        expect(Object.keys(limited).sort()).toEqual(["code", "ok", "retryAfter"]);
        expect(limited).toMatchObject({ ok: false, code: "rate_limited" });
        expect(limited.retryAfter).toBeGreaterThan(100);
      });

      it("[GHB-033] the githubTest budget answers 429 with Retry-After after 10 tests", async () => {
        // No token stored: every test is not_configured and makes no request.
        await configureGithub(db, { username: FIGMA_LOGIN });
        for (let i = 0; i < 10; i++) {
          expect(await json(await call("POST", "/admin/github/test"))).toEqual({
            ok: false,
            code: "not_configured",
          });
        }
        const res = await call("POST", "/admin/github/test");
        expect(res.status).toBe(429);
        expect((await errorOf(res)).code).toBe("rate_limited");
        expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0);
      });
    });

    describe("GET /api/cron/github-refresh", () => {
      it("[GHB-034] without a username and token it answers refreshed false with no request", async () => {
        await configureGithub(db, { username: FIGMA_LOGIN });
        const res = await app.request(`${BASE}/api/cron/github-refresh`);
        expect(res.status).toBe(200);
        expect(res.headers.get("cache-control")).toBe("no-store");
        expect(await res.json()).toEqual({ refreshed: false });
        expect(await readSnapshotRow(db)).toBeUndefined();
      });

      it("[GHB-034] refreshes once, then is a no-op while the snapshot is younger than 20 hours", async () => {
        await configureGithub(db, { username: FIGMA_LOGIN, token: SENTINEL_TOKEN });
        const fetch = githubFetch(jsonResponse(figmaResponse()));
        fetchImpl = fetch;
        expect(await (await app.request(`${BASE}/api/cron/github-refresh`)).json()).toEqual({
          refreshed: true,
        });
        expect(await (await app.request(`${BASE}/api/cron/github-refresh`)).json()).toEqual({
          refreshed: false,
        });
        expect(fetch).toHaveBeenCalledTimes(1);
        expect((await readSnapshotRow(db))?.total).toBe(FIGMA_TOTAL);
      });

      it("[GHB-034] takes no input: a query, a body or an Authorization header changes nothing", async () => {
        await configureGithub(db, { username: FIGMA_LOGIN, token: SENTINEL_TOKEN });
        await writeSnapshot(db, {
          username: FIGMA_LOGIN,
          calendar: await figmaCalendar(),
          fetchedAgo: "30 hours",
        });
        const fetch = githubFetch(
          jsonResponse({ message: `nope ${SENTINEL_TOKEN}` }, { status: 502 }),
        );
        fetchImpl = fetch;
        const res = await app.request(
          `${BASE}/api/cron/github-refresh?url=https://evil.example/graphql&trigger=owner&login=octo-cat`,
          { headers: { authorization: "Bearer anything" } },
        );
        // A failure answers false, never a code or a reason.
        expect(await res.json()).toEqual({ refreshed: false });
        expect(fetch).toHaveBeenCalledTimes(1);
        expect(fetch.foreignUrls).toEqual([]);
        expect((await readSnapshotRow(db))?.username).toBe(FIGMA_LOGIN);
      });
    });

    describe("POST /api/github/refresh", () => {
      const retry = (init: { headers?: Record<string, string>; body?: string } = {}) =>
        app.request(`${BASE}/api/github/refresh?url=https://evil.example`, {
          method: "POST",
          headers: init.headers ?? publicHeaders(),
          body: init.body,
        });

      it("[GHB-035] answers the state name only and is throttled to one request per 10 minutes", async () => {
        await configureGithub(db, { username: FIGMA_LOGIN, token: SENTINEL_TOKEN });
        await writeSnapshot(db, {
          username: FIGMA_LOGIN,
          lastErrorCode: "network",
          attemptedAgo: "11 minutes",
        });
        const fetch = githubFetch(jsonResponse(figmaResponse()));
        fetchImpl = fetch;

        const first = await retry();
        expect(first.status).toBe(200);
        expect(first.headers.get("cache-control")).toBe("no-store");
        expect(await first.json()).toEqual({ state: "ready" });
        expect(await (await retry()).json()).toEqual({ state: "ready" });
        expect(fetch).toHaveBeenCalledTimes(1);
        expect(fetch.foreignUrls).toEqual([]);
      });

      it("[GHB-035] a failure answers the error state with no code", async () => {
        await configureGithub(db, { username: FIGMA_LOGIN, token: SENTINEL_TOKEN });
        fetchImpl = githubFetch(jsonResponse({ message: "Bad credentials" }, { status: 401 }));
        expect(await (await retry()).json()).toEqual({ state: "error" });
      });

      it("[GHB-035] another origin, a missing origin and a non-empty body are refused before any work", async () => {
        await configureGithub(db, { username: FIGMA_LOGIN, token: SENTINEL_TOKEN });
        const cross = await retry({
          headers: { Origin: "https://evil.example", "x-forwarded-for": ip },
        });
        expect(cross.status).toBe(403);
        const none = await retry({ headers: { "x-forwarded-for": ip } });
        expect(none.status).toBe(403);
        const body = await retry({
          headers: { ...publicHeaders(), "Content-Type": "application/json" },
          body: JSON.stringify({ login: OTHER_LOGIN }),
        });
        expect(body.status).toBe(413);
        expect(await readSnapshotRow(db)).toBeUndefined();
      });

      it("[GHB-035] the githubRetry budget answers 429 with Retry-After after 5 retries per client", async () => {
        await configureGithub(db, { username: FIGMA_LOGIN });
        for (let i = 0; i < 5; i++) expect((await retry()).status).toBe(200);
        const res = await retry();
        expect(res.status).toBe(429);
        expect((await errorOf(res)).code).toBe("rate_limited");
        expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0);
        // Another client has its own budget.
        ip = randomIp();
        expect((await retry()).status).toBe(200);
      });
    });

    describe("the token never leaves the server", () => {
      it("[GHB-020] a sentinel token saved through PUT is absent from every GitHub and settings route response", async () => {
        const logs: string[] = [];
        for (const method of ["log", "info", "warn", "error", "debug"] as const) {
          vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
            logs.push(args.map(String).join(" "));
          });
        }
        try {
          await configureGithub(db, { username: null });
          // GitHub echoes the token in a failure body and a header; none of it may come back.
          fetchImpl = githubFetch(
            textResponse(`Bad credentials for ${SENTINEL_TOKEN}`, {
              status: 401,
              headers: { "x-echo": SENTINEL_TOKEN },
            }),
          );
          const tail = SENTINEL_TOKEN.slice(-8);
          const responses: Response[] = [];
          responses.push(
            await call("PUT", "/admin/github", {
              username: FIGMA_LOGIN,
              token: SENTINEL_TOKEN,
              version: await settingsVersion(),
            }),
          );
          expect(await tokenRow()).toBeDefined();
          responses.push(await call("GET", "/admin/github"));
          responses.push(await call("POST", "/admin/github/test"));
          responses.push(
            await call("PUT", "/admin/github", {
              username: FIGMA_LOGIN,
              token: `${SENTINEL_TOKEN} x`,
              version: await settingsVersion(),
            }),
          );
          responses.push(await call("GET", "/admin/settings"));
          responses.push(await call("GET", "/admin/settings/secrets"));
          responses.push(await app.request(`${BASE}/api/settings/public`));
          responses.push(await app.request(`${BASE}/api/cron/github-refresh`));
          responses.push(
            await app.request(`${BASE}/api/github/refresh`, {
              method: "POST",
              headers: publicHeaders(),
            }),
          );
          responses.push(await call("DELETE", "/admin/github/token"));
          for (const res of responses) {
            const text = await res.text();
            const head = JSON.stringify([...res.headers.entries()]);
            expect(text, res.url).not.toContain(SENTINEL_TOKEN);
            expect(text, res.url).not.toContain(tail);
            // Not even a masked last four (OD-263).
            expect(text, res.url).not.toMatch(/[•*.]{2,}\s*9999/u);
            expect(head, res.url).not.toContain(SENTINEL_TOKEN);
          }
          expect(logs.join("\n")).not.toContain(SENTINEL_TOKEN);
        } finally {
          vi.restoreAllMocks();
        }
      });
    });
  },
);
