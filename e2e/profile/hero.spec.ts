import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { createDb } from "../../src/server/db/client";
import { seed } from "../../src/server/db/seed";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { prodOrigin } from "../support/servers";
import { e2eDbLock } from "../support/db-lock";
import { e2eTestDatabaseUrl } from "../support/test-db";

const testUrl = e2eTestDatabaseUrl();

const dbLock = e2eDbLock(testUrl);
test.beforeAll(() => dbLock.acquire());

test.beforeAll(async () => {
  const notReady = await testDbNotReadyReason(testUrl);
  test.skip(Boolean(notReady), `needs prepared test DB: ${notReady}`);
  const { db, pool } = createDb(testUrl!);
  await seed(db);
  await pool.end();
});

test("[PRO-040] [PRO-041] [PRO-044] [PRO-045] public / Hero renders responsively with zero horizontal overflow and passes axe", async ({
  page,
}) => {
  const res = await page.goto(`${prodOrigin}/`);
  expect(res?.status()).toBe(200);

  const heading = page.locator("h1");
  await expect(heading).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);

  // Meta description falls back to hero bio when site description is empty (PRO-044, SET-035)
  const metaDesc = await page.locator('meta[name="description"]').getAttribute("content");
  expect(metaDesc?.length ?? 0).toBeGreaterThan(20);

  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  expect(violations).toEqual([]);
});

test.afterAll(() => dbLock.release());
