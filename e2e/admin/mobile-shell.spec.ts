import { randomBytes } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { eq } from "drizzle-orm";
import { expect, test, type BrowserContext, type TestInfo } from "@playwright/test";
import { createAuth } from "../../src/features/auth/server/auth";
import { createTestOwner, totp, type TestOwner } from "../../src/features/auth/testing/owner";
import { createDb, type Db } from "../../src/server/db/client";
import { user } from "../../src/server/db/schema";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { e2eAuthSecret, prodOrigin } from "../support/servers";
import { e2eDbLock } from "../support/db-lock";
import { e2eTestDatabaseUrl } from "../support/test-db";

// Mobile shell verification at 390x844 (plus breakpoint check at lg = 1024px) against Next prod server.
test.describe.configure({ mode: "serial" });

const testUrl = e2eTestDatabaseUrl();
let notReady: string | undefined = "not checked";

const onlyMobile = (testInfo: TestInfo) =>
  test.skip(testInfo.project.name !== "mobile-390", "mobile shell checks run once on mobile-390");

const ip = () => `10.91.${randomBytes(1)[0]! % 250}.${randomBytes(1)[0]! % 250}`;

let db: Db | undefined;
let closeDb: (() => Promise<void>) | undefined;
let owner: TestOwner | undefined;

const dbLock = e2eDbLock(testUrl);
test.beforeAll(() => dbLock.acquire());

test.beforeAll(async ({}, testInfo) => {
  if (testInfo.project.name !== "mobile-390") return;
  notReady = await testDbNotReadyReason(testUrl);
  if (notReady) return;
  const conn = createDb(testUrl!);
  db = conn.db;
  closeDb = () => conn.pool.end();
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
  onlyMobile(testInfo);
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
});

async function signInContext(context: BrowserContext) {
  const headers = { origin: prodOrigin, "x-forwarded-for": ip() };
  const signInRes = await context.request.post(`${prodOrigin}/api/auth/sign-in/email`, {
    headers,
    data: { email: owner!.email, password: owner!.password },
  });
  expect(signInRes.status()).toBe(200);
  const verifyRes = await context.request.post(`${prodOrigin}/api/auth/two-factor/verify-totp`, {
    headers,
    data: { code: totp(owner!.secret) },
  });
  expect(verifyRes.status()).toBe(200);
}

test("[ADM-015] [ADM-016] [ADM-017] [ADM-020] [ADM-021] [ADM-022] [ADM-024] [ADM-033] mobile shell shows Root/Detail bars and bottom tab bar below lg with zero overflow and passes axe", async ({
  browser,
}) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await signInContext(context);
  const page = await context.newPage();

  await page.goto(`${prodOrigin}/admin`);
  await expect(page.locator('[data-slot="admin-sidebar"]')).toBeHidden();
  await expect(page.locator('[data-slot="mobile-app-bar"][data-variant="root"]')).toBeVisible();
  const tabNav = page.getByRole("navigation", { name: "Mobile admin" });
  await expect(tabNav).toBeVisible();
  await expect(tabNav.getByRole("link", { name: "Overview" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  // Navigate to Content hub -> Experience detail route
  await tabNav.getByRole("link", { name: "Content" }).click();
  await expect(page).toHaveURL(`${prodOrigin}/admin/content`);
  await expect(page.getByRole("heading", { name: "Content", level: 1 })).toBeVisible();
  // The Content list ends with Testimonials (TST-052), linking its page.
  await expect(page.locator('[data-slot="content-row"]').last()).toHaveAttribute(
    "href",
    "/admin/testimonials",
  );

  await page.getByRole("link", { name: "Experience" }).click();
  await expect(page).toHaveURL(`${prodOrigin}/admin/experience`);
  const detailBar = page.locator('[data-slot="mobile-app-bar"][data-variant="detail"]');
  await expect(detailBar).toBeVisible();
  await detailBar.getByRole("link", { name: "Back" }).click();
  await expect(page).toHaveURL(`${prodOrigin}/admin/content`);

  // No horizontal overflow at 390px
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);

  // Axe clean on mobile shell in Light & Dark
  for (const mode of ["light", "dark"] as const) {
    await context.addCookies([{ name: "plinth-mode", value: mode, url: prodOrigin }]);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(violations, `mobile axe ${mode}`).toEqual([]);
  }

  // Breakpoint switch at lg (1024px) — OD-54
  await page.setViewportSize({ width: 1024, height: 800 });
  await expect(page.locator('[data-slot="admin-sidebar"]')).toBeVisible();
  await expect(tabNav).toBeHidden();
  await page.setViewportSize({ width: 390, height: 844 });

  // Mobile Sign out via account sheet
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(`${prodOrigin}/admin/sign-in`);

  await context.close();
});

test.afterAll(() => dbLock.release());
