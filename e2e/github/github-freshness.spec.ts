import { expect, test } from "@playwright/test";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { e2eDbLock } from "../support/db-lock";
import { openFixture, type PublicFixture } from "../support/experience-public";
import {
  E2E_GITHUB_LOGIN,
  readGithubRow,
  readGithubUsername,
  tokenStored,
} from "../support/github-fixture";
import { clearGithubHome, openGithubHome, seedGithubHome } from "../support/github-public";
import { prodOrigin } from "../support/servers";
import { e2eTestDatabaseUrl } from "../support/test-db";

/*
 * Freshness of the static `/` (GHB-070): an admin save reaches the prerendered page without a redeploy. No token is
 * stored, so the save makes no GitHub request (`not_configured`); the new handle drops the old snapshot (GHB-007), and
 * with no token and no calendar the section is hidden (OD-269 amended), never a loading frame. Once, at 1440.
 */

test.describe.configure({ mode: "serial", timeout: 120_000 });

const testUrl = e2eTestDatabaseUrl();
const dbLock = e2eDbLock(testUrl);
let fx: PublicFixture | undefined;
let notReady: string | undefined;

const NEW_LOGIN = "plinth-e2e-renamed";

test.beforeAll(() => dbLock.acquire());
test.beforeAll(async ({ playwright }) => {
  notReady = await testDbNotReadyReason(testUrl);
  if (notReady) return;
  fx = await openFixture(playwright, testUrl!);
});
test.afterAll(async () => {
  if (fx) {
    await clearGithubHome(fx).catch(() => {});
    await fx.close();
  }
  await dbLock.release();
});
test.beforeEach(async ({}, info) => {
  test.skip(info.project.name !== "desktop-1440", "data rule, once at 1440");
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
});

test("[GHB-070] a username saved in the admin reaches the static home without a redeploy: the old calendar goes, the section hides", async ({
  page,
}) => {
  const { db, api } = fx!;
  await seedGithubHome(fx!, "ready");
  const suffix = page.locator('#github [data-slot="section-header"] p').first();
  // Before the write: the seeded calendar under the seeded handle.
  await openGithubHome(page);
  await expect(suffix).toHaveText(`· @${E2E_GITHUB_LOGIN}`);
  await expect(page.locator("#github figure").getByRole("img")).toHaveAccessibleName(
    "1045 contributions in the last year on GitHub",
  );

  // The owner saves a new handle; no token is stored, so the save answers without calling GitHub.
  expect(await tokenStored(db)).toBe(false);
  const got = await api.get(`${prodOrigin}/api/admin/github`);
  expect(got.ok(), `GET /api/admin/github: ${got.status()}`).toBe(true);
  const { version } = (await got.json()) as { version: number };
  const saved = await api.put(`${prodOrigin}/api/admin/github`, {
    data: { username: NEW_LOGIN, version },
  });
  expect(saved.ok(), `PUT /api/admin/github: ${saved.status()} ${await saved.text()}`).toBe(true);
  expect((await saved.json()).refresh).toMatchObject({ ok: false, code: "not_configured" });
  expect(await readGithubUsername(db)).toBe(NEW_LOGIN);
  // The other person's calendar is gone (GHB-007).
  expect(await readGithubRow(db)).toBeNull();

  // A revalidated `/` may serve the stale copy once while it regenerates: reload until the new state shows. The new
  // handle has no calendar and no token can fetch one, so the section, its navbar link and the hero stat are gone.
  await expect(async () => {
    await page.goto(`${prodOrigin}/`);
    await expect(page.locator("#github")).toHaveCount(0, { timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
  await expect(page.locator('[data-slot="home-navbar"] a[href="#github"]')).toHaveCount(0);
  await expect(page.locator('[data-slot="github-loading"]')).toHaveCount(0);
  await expect(page.locator("#hero")).not.toContainText("GitHub contributions this year");
});
