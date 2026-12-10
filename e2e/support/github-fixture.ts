import { eq, sql } from "drizzle-orm";
import { normaliseCalendar } from "../../src/features/github/lib/calendar";
import {
  figmaResponse,
  FIGMA_LOGIN,
} from "../../src/features/github/__tests__/support/figma-calendar";
import type { Db } from "../../src/server/db/client";
import { githubSnapshot, secret, siteSettings } from "../../src/server/db/schema";
import { saveSecret } from "../../src/server/secrets-store";
import { expect, type APIRequestContext } from "@playwright/test";
import { e2eAuthSecret, prodOrigin } from "./servers";

/**
 * GitHub state for the e2e, written straight to the Neon test branch: the username, the snapshot row and the
 * encrypted token. Nothing here calls a route, so the server never refreshes and no request reaches GitHub
 * (GHB-020, "No test reaches the network").
 */

export const GITHUB_TOKEN_KEY = "github.token";
export const E2E_GITHUB_LOGIN = FIGMA_LOGIN;

/** A token-shaped sentinel that must never appear in any page or response (GHB-020). */
export const GITHUB_SENTINEL_TOKEN = "github_pat_E2E_SENTINEL_9f3c2a7b1d4e6f8a0b2c4d6e";

/** The e2e production server's key material (playwright.config.ts passes `e2eAuthSecret`), so the server can read it. */
const serverKeys = () => e2eAuthSecret;

export type GithubFixture = {
  username: string | null;
  /** Store the sentinel token, readable by the server (true), under other key material (unreadable), or none. */
  token?: "sentinel" | "unreadable" | null;
  /** The snapshot row: a stored calendar, a recorded failure without one, or none. */
  snapshot?: "ready" | "failed" | "rate_limited" | null;
};

export async function setGithubState(db: Db, state: GithubFixture): Promise<void> {
  await db
    .update(siteSettings)
    .set({ githubUsername: state.username })
    .where(eq(siteSettings.id, 1));
  await db.delete(secret).where(eq(secret.key, GITHUB_TOKEN_KEY));
  if (state.token === "sentinel") {
    await saveSecret(GITHUB_TOKEN_KEY, GITHUB_SENTINEL_TOKEN, { db, keySource: serverKeys });
  } else if (state.token === "unreadable") {
    await saveSecret(GITHUB_TOKEN_KEY, GITHUB_SENTINEL_TOKEN, {
      db,
      keySource: () => "not-the-e2e-server-secret-not-the-e2e-server",
    });
  }
  await db.delete(githubSnapshot);
  const login = state.username ?? E2E_GITHUB_LOGIN;
  if (state.snapshot === "ready") {
    const calendar = normaliseCalendar(figmaResponse(), login);
    await db.insert(githubSnapshot).values({
      id: 1,
      username: login,
      calendar,
      total: calendar.total,
      fetchedAt: sql`now() - interval '2 hours'`,
      lastAttemptAt: sql`now() - interval '2 hours'`,
    });
  } else if (state.snapshot === "rate_limited") {
    await db.insert(githubSnapshot).values({
      id: 1,
      username: login,
      lastAttemptAt: sql`now() - interval '5 minutes'`,
      lastErrorCode: "rate_limited",
      lastErrorAt: sql`now() - interval '5 minutes'`,
      rateLimitResetAt: sql`now() + interval '1 hour'`,
    });
  } else if (state.snapshot === "failed") {
    await db.insert(githubSnapshot).values({
      id: 1,
      username: login,
      lastAttemptAt: sql`now() - interval '5 minutes'`,
      lastErrorCode: "bad_credentials",
      lastErrorAt: sql`now() - interval '5 minutes'`,
    });
  }
}

/** Stores a token readable by the e2e server, as a save whose token landed would (no route, no refresh). */
export async function storeGithubToken(db: Db, value: string): Promise<void> {
  await saveSecret(GITHUB_TOKEN_KEY, value, { db, keySource: serverKeys });
}

/** Puts the test branch back: no username, no token, no snapshot. */
export async function clearGithubState(db: Db): Promise<void> {
  await setGithubState(db, { username: null, token: null, snapshot: null });
}

export async function readGithubRow(db: Db) {
  const [row] = await db.select().from(githubSnapshot);
  return row ?? null;
}

export async function readGithubUsername(db: Db): Promise<string | null> {
  const [row] = await db.select().from(siteSettings).where(eq(siteSettings.id, 1));
  return row?.githubUsername ?? null;
}

export async function tokenStored(db: Db): Promise<boolean> {
  const rows = await db.select().from(secret).where(eq(secret.key, GITHUB_TOKEN_KEY));
  return rows.length > 0;
}

/** Saves the stored username unchanged (no token, no refresh): revalidates `github` and `site-settings`. */
export async function revalidateGithub(api: APIRequestContext) {
  const got = await api.get(`${prodOrigin}/api/admin/github`);
  expect(got.ok(), `GET /api/admin/github: ${got.status()}`).toBe(true);
  const { username, version } = (await got.json()) as { username: string | null; version: number };
  const res = await api.put(`${prodOrigin}/api/admin/github`, { data: { username, version } });
  expect(res.ok(), `PUT /api/admin/github: ${res.status()} ${await res.text()}`).toBe(true);
  expect((await res.json()).refresh).toBeNull();
}
