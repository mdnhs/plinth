import { eq, sql } from "drizzle-orm";
import { expect, type APIRequestContext, type Page } from "@playwright/test";
import {
  calendarResponse,
  uniformDays,
} from "../../src/features/github/__tests__/support/figma-calendar";
import { normaliseCalendar } from "../../src/features/github/lib/calendar";
import { githubSnapshot, rateLimit } from "../../src/server/db/schema";
import { clearGithubState, E2E_GITHUB_LOGIN, setGithubState } from "./github-fixture";
import type { PublicFixture } from "./experience-public";
import { prodOrigin } from "./servers";
import { clearPublicTestimonials, seedPublicTestimonials } from "./testimonials-public";

/*
 * Fixtures of the public GitHub e2e spec. The home is the Testimonials spec's clean page with no testimonial (roles,
 * projects, education, stack, posts and quotes removed), so only the GitHub section follows the hero. The username
 * and the snapshot are written straight to the test branch (`github-fixture.ts`); no token is ever stored, so no
 * path can refresh and no request reaches GitHub. The cached reads are revalidated through the GitHub admin route:
 * a save of the unchanged username makes no request and revalidates `github` and `site-settings`.
 */

/** The drawn layout entry (GHB-060, OD-104): title and intro as the sample seed will set them. */
export const GITHUB_SECTION = {
  title: "GitHub Contributions",
  intro: "Day-to-day commits across work and side projects.",
};

export type GithubHome = "ready" | "pending" | "error" | "zero" | "ready-after-failure";

/** Sets one section's layout entry through the API (revalidates `homepage-layout`). */
export async function setSectionLayout(
  api: APIRequestContext,
  type: string,
  entry: { title?: string; intro?: string; visible?: boolean },
) {
  const got = await api.get(`${prodOrigin}/api/admin/sections`);
  expect(got.ok(), `GET /api/admin/sections: ${got.status()}`).toBe(true);
  const layout = await got.json();
  type Entry = { type: string; visible: boolean; title?: string; intro?: string };
  const sections = (layout.sections as Entry[]).map((s) => {
    if (s.type !== type) return s;
    const rest = { ...s };
    delete rest.title;
    delete rest.intro;
    return {
      ...rest,
      visible: entry.visible ?? true,
      ...(entry.title ? { title: entry.title } : {}),
      ...(entry.intro ? { intro: entry.intro } : {}),
    };
  });
  const res = await api.put(`${prodOrigin}/api/admin/sections`, {
    data: { sections, version: layout.version },
  });
  expect(res.ok(), `PUT /api/admin/sections: ${res.status()} ${await res.text()}`).toBe(true);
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

/** The clean home with the GitHub section in `state` (always without a token). */
export async function seedGithubHome(
  fx: PublicFixture,
  state: GithubHome,
  entry: { title?: string; intro?: string; visible?: boolean } = GITHUB_SECTION,
) {
  await seedPublicTestimonials(fx, []);
  const { db, api } = fx;
  // A fresh public Retry budget (5 per 10 minutes per client key, GHB-035), so re-runs never meet a 429.
  await db.delete(rateLimit).where(eq(rateLimit.name, "githubRetry"));
  const snapshot =
    state === "ready" || state === "ready-after-failure"
      ? "ready"
      : state === "error"
        ? "failed"
        : null;
  await setGithubState(db, { username: E2E_GITHUB_LOGIN, token: null, snapshot });
  if (state === "ready-after-failure") {
    // GHB-068: the last refresh failed after a calendar was stored.
    await db
      .update(githubSnapshot)
      .set({
        lastAttemptAt: sql`now() - interval '5 minutes'`,
        lastErrorCode: "github_unavailable",
        lastErrorAt: sql`now() - interval '5 minutes'`,
      })
      .where(eq(githubSnapshot.id, 1));
  }
  if (state === "zero") {
    // GHB-067: an account with no contribution in the year (the drawn date range, every day 0).
    const calendar = normaliseCalendar(
      calendarResponse(uniformDays("2025-11-23", 366, 0), 0),
      E2E_GITHUB_LOGIN,
    );
    await db.insert(githubSnapshot).values({
      id: 1,
      username: E2E_GITHUB_LOGIN,
      calendar,
      total: 0,
      fetchedAt: sql`now() - interval '2 hours'`,
      lastAttemptAt: sql`now() - interval '2 hours'`,
    });
  }
  await setSectionLayout(api, "github", entry);
  await revalidateGithub(api);
}

/** No username, token or snapshot; the layout entry back to its default; caches revalidated. */
export async function clearGithubHome(fx: PublicFixture) {
  await clearGithubState(fx.db);
  await setSectionLayout(fx.api, "github", {});
  await revalidateGithub(fx.api);
  await clearPublicTestimonials(fx);
}

/** Opens `/` and waits for the fonts; the section scrolled into view when present. */
export async function openGithubHome(page: Page) {
  await page.goto(`${prodOrigin}/`);
  await expect(page.locator("#hero")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const section = page.locator("#github");
  if (await section.count()) await section.scrollIntoViewIfNeeded();
}
