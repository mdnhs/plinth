import { randomBytes } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { eq } from "drizzle-orm";
import { expect, test, type BrowserContext, type TestInfo } from "@playwright/test";
import { createAuth } from "../../src/features/auth/server/auth";
import { createTestOwner, totp, type TestOwner } from "../../src/features/auth/testing/owner";
import { createDb, type Db } from "../../src/server/db/client";
import { experience, user } from "../../src/server/db/schema";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { prodOrigin, e2eAuthSecret } from "../support/servers";
import { e2eDbLock } from "../support/db-lock";
import { e2eTestDatabaseUrl } from "../support/test-db";

// Desktop shell checks at 1440x900 against the built production server on the Neon test branch.
test.describe.configure({ mode: "serial" });

const testUrl = e2eTestDatabaseUrl();
let notReady: string | undefined = "not checked";

const onlyOnce = (testInfo: TestInfo) =>
  test.skip(testInfo.project.name !== "desktop-1440", "desktop shell checks run on desktop-1440");

const ip = () => `10.89.${randomBytes(1)[0]! % 250}.${randomBytes(1)[0]! % 250}`;

let db: Db | undefined;
let closeDb: (() => Promise<void>) | undefined;
let owner: TestOwner | undefined;

const dbLock = e2eDbLock(testUrl);
test.beforeAll(() => dbLock.acquire());

test.beforeAll(async ({}, testInfo) => {
  if (testInfo.project.name !== "desktop-1440") return;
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
  onlyOnce(testInfo);
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  // Experience is built (EXP-078 shows a count when roles exist); roles left by other specs would add one.
  await db?.delete(experience);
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

test("[ADM-010] [ADM-073] desktop shell renders 256px sticky sidebar, 64px sticky topbar, landmarks and empty placeholder routes", async ({
  browser,
}) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await signInContext(context);
  const page = await context.newPage();

  await page.goto(`${prodOrigin}/admin`);
  const sidebar = page.locator('[data-slot="admin-sidebar"]');
  const topbar = page.locator('[data-slot="admin-topbar"]');
  await expect(sidebar).toBeVisible();
  await expect(topbar).toBeVisible();

  const sbBox = (await sidebar.boundingBox())!;
  const tbBox = (await topbar.boundingBox())!;
  expect(sbBox.width).toBe(256);
  expect(tbBox.height).toBe(64);
  expect(tbBox.x).toBe(256);
  expect(tbBox.width).toBe(1184);

  // Landmarks (ADM-071)
  await expect(page.getByRole("navigation", { name: "Admin" })).toBeVisible();
  await expect(page.getByRole("banner")).toBeVisible();
  await expect(page.getByRole("main")).toBeVisible();

  // No counts or unread badges on unbuilt slices (ADM-012)
  await expect(sidebar.locator('[data-slot="nav-count"]')).toHaveCount(0);
  await expect(sidebar.locator('[data-slot="nav-unread"]')).toHaveCount(0);

  // Navigate to an unbuilt slice placeholder route (ADM-012); Experience is built (EXP-030), Projects is not yet.
  await sidebar.getByRole("link", { name: "Projects" }).click();
  await expect(page).toHaveURL(`${prodOrigin}/admin/projects`);
  await expect(page.getByRole("heading", { name: "Projects", level: 1 })).toBeVisible();
  await expect(page.locator('[data-slot="admin-empty-slot"]')).toBeVisible();
  await expect(sidebar.getByRole("link", { name: "Projects" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(topbar.getByText("Content")).toBeVisible();
  await expect(topbar.getByText("Projects")).toBeVisible();

  // Sticky check on scroll (ADM-015)
  await page.evaluate(() => window.scrollBy(0, 200));
  expect((await sidebar.boundingBox())!.y).toBe(0);
  expect((await topbar.boundingBox())!.y).toBe(0);

  // Keyboard ⌘K / Ctrl+K jump-to palette (ADM-072, OD-49)
  await page.keyboard.press("Control+k");
  const searchInput = topbar.getByPlaceholder("Search or jump to…");
  await expect(searchInput).toBeFocused();
  await searchInput.fill("Messages");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`${prodOrigin}/admin/messages`);

  // Axe clean on placeholder shell in Light and Dark
  for (const mode of ["light", "dark"] as const) {
    await context.addCookies([
      {
        name: "plinth-mode",
        value: mode,
        url: prodOrigin,
      },
    ]);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(violations, `axe ${mode}`).toEqual([]);
  }

  await context.close();
});

test("[AUTH-029] sign out ends the session and prevents returning to /admin", async ({
  browser,
}) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await signInContext(context);
  const page = await context.newPage();
  await page.goto(`${prodOrigin}/admin`);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(`${prodOrigin}/admin/sign-in`);

  await page.goto(`${prodOrigin}/admin`);
  await expect(page).toHaveURL(`${prodOrigin}/admin/sign-in?next=%2Fadmin`);
  await context.close();
});

test.afterAll(() => dbLock.release());
