import { randomBytes } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { eq } from "drizzle-orm";
import { expect, test, type BrowserContext, type TestInfo } from "@playwright/test";
import { createAuth } from "../../src/features/auth/server/auth";
import { createTestOwner, totp, type TestOwner } from "../../src/features/auth/testing/owner";
import { createDb, type Db } from "../../src/server/db/client";
import { user } from "../../src/server/db/schema";
import { seed } from "../../src/server/db/seed";
import { seedSample } from "../../src/server/db/seed-sample";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { e2eAuthSecret, prodOrigin } from "../support/servers";
import { e2eDbLock } from "../support/db-lock";
import { e2eTestDatabaseUrl } from "../support/test-db";

const testUrl = e2eTestDatabaseUrl();
let notReady: string | undefined = "not checked";

const onlyDesktopOrMobile = (testInfo: TestInfo, target: "desktop-1440" | "mobile-390") =>
  test.skip(testInfo.project.name !== target, `runs on ${target}`);

const ip = () => `10.96.${randomBytes(1)[0]! % 250}.${randomBytes(1)[0]! % 250}`;

let db: Db | undefined;
let closeDb: (() => Promise<void>) | undefined;
let owner: TestOwner | undefined;

const dbLock = e2eDbLock(testUrl);
test.beforeAll(() => dbLock.acquire());

test.beforeAll(async ({}, testInfo) => {
  if (testInfo.project.name !== "desktop-1440" && testInfo.project.name !== "mobile-390") return;
  notReady = await testDbNotReadyReason(testUrl);
  if (notReady) return;
  const conn = createDb(testUrl!);
  db = conn.db;
  closeDb = () => conn.pool.end();
  await seed(db);
  // The greeting uses the published name: seed the fictional sample profile explicitly.
  await seedSample(db);
  const auth = createAuth({
    db,
    secret: e2eAuthSecret,
    baseURL: prodOrigin,
    trustedOrigins: [prodOrigin],
    production: false,
  });
  owner = await createTestOwner(auth);
});

test.afterAll(async () => {
  if (db && owner) {
    await db.delete(user).where(eq(user.id, owner.id));
  }
  await closeDb?.();
});

test.beforeEach(async ({}, testInfo) => {
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  if (testInfo.project.name !== "desktop-1440" && testInfo.project.name !== "mobile-390") {
    test.skip(true, "overview specs run on desktop-1440 and mobile-390");
  }
});

async function signInContext(context: BrowserContext) {
  const headers = { origin: prodOrigin, "x-forwarded-for": ip() };
  await context.request.post(`${prodOrigin}/api/auth/sign-in/email`, {
    headers,
    data: { email: owner!.email, password: owner!.password },
  });
  await context.request.post(`${prodOrigin}/api/auth/two-factor/verify-totp`, {
    headers,
    data: { code: totp(owner!.secret) },
  });
}

test("[ADM-040..047] [ADM-064] desktop /admin overview renders zero states, handles offline banner, and passes axe", async ({
  browser,
}, testInfo) => {
  onlyDesktopOrMobile(testInfo, "desktop-1440");

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    permissions: ["clipboard-read", "clipboard-write"],
  });
  await signInContext(context);
  const page = await context.newPage();

  await page.goto(`${prodOrigin}/admin`);
  const desktop = page.locator('[data-slot="overview-desktop"]');
  await expect(
    desktop.getByRole("heading", { name: /^Good (morning|afternoon|evening), Alex$/, level: 1 }),
  ).toBeVisible();
  await expect(desktop.getByText("2 items")).toBeVisible();
  await expect(desktop.getByText("Complete your hero profile")).toBeVisible();
  await expect(desktop.getByText("No activity yet.")).toBeVisible();

  await desktop.getByRole("button", { name: "Copy portfolio link" }).click();
  await expect(
    page.locator('[data-slot="toast"]', { hasText: "Portfolio link copied" }),
  ).toBeVisible();

  // Offline banner appears immediately on network loss and clears on reconnect (ADM-064).
  await context.setOffline(true);
  await expect(page.locator('[data-slot="offline-banner"]')).toBeVisible();
  await context.setOffline(false);
  await expect(page.locator('[data-slot="offline-banner"]')).toBeHidden();

  for (const mode of ["light", "dark"] as const) {
    await context.addCookies([{ name: "plinth-mode", value: mode, url: prodOrigin }]);
    await page.reload();
    await expect(
      desktop.getByRole("heading", { name: /^Good (morning|afternoon|evening), Alex$/, level: 1 }),
    ).toBeVisible();
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(violations, `overview desktop axe ${mode}`).toEqual([]);
  }

  await context.close();
});

test("[ADM-030] [ADM-050] mobile /admin overview renders compact zero cards and quick add tiles cleanly", async ({
  browser,
}, testInfo) => {
  onlyDesktopOrMobile(testInfo, "mobile-390");

  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await signInContext(context);
  const page = await context.newPage();

  await page.goto(`${prodOrigin}/admin`);
  const mobile = page.locator('[data-slot="overview-mobile"]');
  await expect(
    mobile.getByRole("heading", { name: /^Good (morning|afternoon|evening), Alex$/, level: 1 }),
  ).toBeVisible();
  await expect(mobile.getByText("Complete your hero profile")).toBeVisible();
  await expect(mobile.getByText("Unread")).toBeVisible();
  await expect(mobile.getByText("Draft")).toBeVisible();
  await expect(mobile.getByText("Complete", { exact: true })).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);

  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  expect(violations).toEqual([]);

  await context.close();
});

test.afterAll(() => dbLock.release());
