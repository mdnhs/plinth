import { randomBytes } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { eq } from "drizzle-orm";
import { expect, test, type BrowserContext, type TestInfo } from "@playwright/test";
import { createAuth } from "../../src/features/auth/server/auth";
import { createTestOwner, totp, type TestOwner } from "../../src/features/auth/testing/owner";
import { createDb, type Db } from "../../src/server/db/client";
import { homepageLayout, user } from "../../src/server/db/schema";
import { HOMEPAGE_LAYOUT_DEFAULTS } from "../../src/server/db/seed";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { e2eAuthSecret, prodOrigin } from "../support/servers";
import { e2eDbLock } from "../support/db-lock";
import { e2eTestDatabaseUrl } from "../support/test-db";

// Serial so homepage_layout mutations stay isolated across desktop and mobile specs.
test.describe.configure({ mode: "serial" });

const testUrl = e2eTestDatabaseUrl();
let notReady: string | undefined = "not checked";

const onlyDesktopOrMobile = (testInfo: TestInfo, target: "desktop-1440" | "mobile-390") =>
  test.skip(testInfo.project.name !== target, `runs on ${target}`);

const ip = () => `10.93.${randomBytes(1)[0]! % 250}.${randomBytes(1)[0]! % 250}`;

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
  if (db) {
    await db
      .insert(homepageLayout)
      .values({ id: 1, sections: HOMEPAGE_LAYOUT_DEFAULTS.map((s) => ({ ...s })), version: 1 })
      .onConflictDoUpdate({
        target: homepageLayout.id,
        set: { sections: HOMEPAGE_LAYOUT_DEFAULTS.map((s) => ({ ...s })) },
      });
    if (owner) {
      await db.delete(user).where(eq(user.id, owner.id));
    }
  }
  await closeDb?.();
});

test.beforeEach(async ({}, testInfo) => {
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  if (testInfo.project.name !== "desktop-1440" && testInfo.project.name !== "mobile-390") {
    test.skip(true, "sections specs run on desktop-1440 and mobile-390");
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

test("[SEC-010] [SEC-020] [SEC-021] [SEC-022] [SEC-024] desktop /admin/sections reorders, toggles, persists across reload, rolls back on 500, and passes axe", async ({
  browser,
}, testInfo) => {
  onlyDesktopOrMobile(testInfo, "desktop-1440");

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await signInContext(context);
  const page = await context.newPage();

  await page.goto(`${prodOrigin}/admin/sections`);
  await expect(page.getByRole("heading", { name: "Sections & layout", level: 1 })).toBeVisible();
  await expect(page.locator('[data-slot="section-row"][data-section="hero"]')).toContainText(
    "Always shown",
  );

  // Keyboard reorder: pick up Experience (index 0 of 6), move down once, drop -> saves automatically.
  const handle = page.getByRole("button", { name: "Reorder Experience" });
  await handle.focus();
  await page.keyboard.press("Space");
  await expect(page.locator('[data-slot="sections-live-preview"]')).toContainText("Moving");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Space");
  await expect(page.locator('[data-slot="sections-save-status"]')).toContainText("Saved automatically", {
    timeout: 5000,
  });

  // Toggle GitHub visibility off and wait for autosave.
  await page.getByRole("switch", { name: "Show GitHub contributions on the homepage" }).click();
  await expect(page.locator('[data-slot="sections-save-status"]')).toContainText("Saved automatically", {
    timeout: 5000,
  });

  // Pointer drag: drag Projects up above Experience.
  const dragHandle = page.getByRole("button", { name: "Reorder Projects" });
  const targetRow = page.locator('[data-slot="section-row"][data-section="experience"]');
  const dragBox = (await dragHandle.boundingBox())!;
  const targetBox = (await targetRow.boundingBox())!;
  await page.mouse.move(dragBox.x + dragBox.width / 2, dragBox.y + dragBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(targetBox.x + 20, targetBox.y + 8, { steps: 6 });
  await page.mouse.up();
  await expect(page.locator('[data-slot="sections-save-status"]')).toContainText("Saved automatically", {
    timeout: 5000,
  });

  // Reload and assert persisted order + visibility.
  await page.reload();
  const rows = await page
    .locator('[data-slot="section-row"]:not([data-section="hero"])')
    .evaluateAll((els) => els.map((e) => e.getAttribute("data-section")));
  expect(rows[0]).toBe("github");
  expect(rows[1]).toBe("projects");
  expect(rows[2]).toBe("experience");
  await expect(
    page.getByRole("switch", { name: "Show GitHub contributions on the homepage" }),
  ).not.toBeChecked();

  // Simulated 500 error reverts and shows toast.
  await page.route("**/api/admin/sections", async (route) => {
    if (route.request().method() === "PUT") {
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: "internal", message: "boom" } }),
      });
    } else {
      await route.continue();
    }
  });
  await page.getByRole("switch", { name: "Show GitHub contributions on the homepage" }).click();
  await expect(page.locator('[data-slot="toast"][role="alert"]')).toContainText(
    "Couldn't save changes",
  );
  await expect(
    page.getByRole("switch", { name: "Show GitHub contributions on the homepage" }),
  ).not.toBeChecked();

  await page.unroute("**/api/admin/sections");

  for (const mode of ["light", "dark"] as const) {
    await context.addCookies([{ name: "plinth-mode", value: mode, url: prodOrigin }]);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Sections & layout", level: 1 })).toBeVisible();
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(violations, `sections desktop axe ${mode}`).toEqual([]);
  }

  await context.close();
});

test("[ADM-031] [ADM-032] [SEC-030] [SEC-031] [SEC-032] mobile /admin/site shows Site sections list cleanly with zero overflow and passes axe", async ({
  browser,
}, testInfo) => {
  onlyDesktopOrMobile(testInfo, "mobile-390");

  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await signInContext(context);
  const page = await context.newPage();

  await page.goto(`${prodOrigin}/admin/site`);
  await expect(page.getByText("Saved automatically")).toBeVisible();
  await expect(
    page.locator('[data-slot="mobile-section-row"][data-section="hero"]'),
  ).toContainText("Always shown");
  await expect(page.getByRole("switch", { name: "Show Blog on the homepage" })).toBeVisible();
  await expect(page.locator('a[href="/admin/settings#seo"]')).toBeVisible();
  await expect(page.locator('a[href="/admin/settings#account"]')).toBeVisible();
  await expect(page.locator('a[href="/admin/settings#contact"]')).toHaveCount(0);

  const handleBox = (await page.getByRole("button", { name: "Reorder Experience" }).boundingBox())!;
  expect(handleBox.width).toBeGreaterThanOrEqual(44);
  expect(handleBox.height).toBeGreaterThanOrEqual(44);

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
