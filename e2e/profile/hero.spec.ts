import { randomBytes } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { eq } from "drizzle-orm";
import { expect, test } from "@playwright/test";
import { createAuth } from "../../src/features/auth/server/auth";
import { createTestOwner, totp } from "../../src/features/auth/testing/owner";
import { createDb } from "../../src/server/db/client";
import { user } from "../../src/server/db/schema";
import { seed } from "../../src/server/db/seed";
import { seedSample } from "../../src/server/db/seed-sample";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { e2eAuthSecret, prodOrigin } from "../support/servers";
import { e2eDbLock } from "../support/db-lock";
import { e2eTestDatabaseUrl } from "../support/test-db";

const testUrl = e2eTestDatabaseUrl();

const dbLock = e2eDbLock(testUrl);
test.beforeAll(() => dbLock.acquire());

test.beforeAll(async ({ playwright }) => {
  const notReady = await testDbNotReadyReason(testUrl);
  test.skip(Boolean(notReady), `needs prepared test DB: ${notReady}`);
  const { db, pool } = createDb(testUrl!);
  try {
    await seed(db);
    // The default seed publishes no identity; the hero needs the fictional sample profile.
    await seedSample(db);
    // `/` is prerendered at build time from whatever the branch held then: publish through the admin API so the
    // profile cache tag is revalidated and `/` shows the seeded profile.
    const auth = createAuth({
      db,
      secret: e2eAuthSecret,
      baseURL: prodOrigin,
      trustedOrigins: [prodOrigin],
      production: false,
    });
    const owner = await createTestOwner(auth);
    const api = await playwright.request.newContext();
    try {
      const [a, b] = randomBytes(2);
      const headers = { origin: prodOrigin, "x-forwarded-for": `10.98.${a! % 250}.${b! % 250}` };
      await api.post(`${prodOrigin}/api/auth/sign-in/email`, {
        headers,
        data: { email: owner.email, password: owner.password },
      });
      await api.post(`${prodOrigin}/api/auth/two-factor/verify-totp`, {
        headers,
        data: { code: totp(owner.secret) },
      });
      const state = await (await api.get(`${prodOrigin}/api/admin/profile`, { headers })).json();
      const published = await api.post(`${prodOrigin}/api/admin/profile/publish`, {
        headers,
        data: { version: state.version, profile: state.editing },
      });
      expect(published.status()).toBe(200);
    } finally {
      await api.dispose();
      await db.delete(user).where(eq(user.id, owner.id));
    }
  } finally {
    await pool.end();
  }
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
