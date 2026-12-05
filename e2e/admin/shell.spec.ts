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

test("[ADM-018] [ADM-019] [ADM-073] hamburger collapses the sidebar to a 64px rail with tooltips, persists it in a cookie across reloads, and stays axe clean", async ({
  browser,
}) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await signInContext(context);
  const page = await context.newPage();
  await page.goto(`${prodOrigin}/admin`);

  const sidebar = page.locator('[data-slot="admin-sidebar"]');
  const topbar = page.locator('[data-slot="admin-topbar"]');
  const nav = page.getByRole("navigation", { name: "Admin" });
  const toggle = topbar.getByRole("button", { name: "Collapse sidebar" });

  // Expanded (default): Figma widths, the hamburger 44x44 at the topbar's left padding, breadcrumb after it.
  await expect(sidebar).toHaveAttribute("data-state", "expanded");
  expect((await sidebar.boundingBox())!.width).toBe(256);
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(toggle).toHaveAttribute("aria-controls", "admin-sidebar");
  const toggleBox = (await toggle.boundingBox())!;
  // Centred in the 63px above the 1px bottom border, like Figma's search field and button (y 13.5).
  expect(toggleBox).toEqual({ x: 256 + 32, y: 9.5, width: 44, height: 44 });
  // Borderless ghost button (owner ruling): no border at rest, on hover and on keyboard focus.
  const borderOf = () =>
    topbar.locator('[data-slot="admin-sidebar-toggle"]').evaluate((el) => {
      const cs = getComputedStyle(el);
      return [cs.borderTopWidth, cs.borderRightWidth, cs.borderBottomWidth, cs.borderLeftWidth];
    });
  expect(await borderOf()).toEqual(["0px", "0px", "0px", "0px"]);
  expect(await toggle.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(
    "rgba(0, 0, 0, 0)",
  );
  await toggle.hover();
  expect(await borderOf()).toEqual(["0px", "0px", "0px", "0px"]);
  await toggle.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(toggle).toBeFocused();
  expect(await borderOf()).toEqual(["0px", "0px", "0px", "0px"]);
  expect(await toggle.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe("solid");
  await page.mouse.move(800, 500);
  const crumbBox = (await topbar.locator('[data-slot="admin-topbar-breadcrumb"]').boundingBox())!;
  expect(crumbBox.x).toBe(256 + 32 + 44 + 12);
  // Search and View site keep their Figma places at the right edge.
  const searchBox = (await topbar.locator('[data-slot="admin-topbar-search"]').boundingBox())!;
  expect(searchBox.width).toBe(300);

  // Width transition is 200ms, and 0s with reduced motion.
  expect(await sidebar.evaluate((el) => getComputedStyle(el).transitionDuration)).toBe("0.2s");
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await sidebar.evaluate((el) => getComputedStyle(el).transitionDuration)).toBe("0s");

  // Collapse.
  await toggle.click();
  await expect(sidebar).toHaveAttribute("data-state", "collapsed");
  const expandToggle = topbar.getByRole("button", { name: "Expand sidebar" });
  await expect(expandToggle).toHaveAttribute("aria-expanded", "false");
  expect(await borderOf()).toEqual(["0px", "0px", "0px", "0px"]);
  await expect.poll(async () => (await sidebar.boundingBox())!.width).toBe(64);
  await expect.poll(async () => (await topbar.boundingBox())!.x).toBe(64);
  expect((await topbar.boundingBox())!.width).toBe(1440 - 64);

  // Rail items: 40x36 at x 12, names announced, headings kept for screen readers, active state kept.
  const links = nav.getByRole("link");
  const count = await links.count();
  expect(count).toBeGreaterThan(5);
  for (let i = 0; i < count; i += 1) {
    const box = (await links.nth(i).boundingBox())!;
    expect(box.width).toBe(40);
    expect(box.height).toBe(36);
    expect(box.x).toBe(12);
  }
  const overview = nav.getByRole("link", { name: "Overview" });
  await expect(overview).toHaveAttribute("aria-current", "page");
  await expect(overview.locator('[data-slot="nav-active-bar"]')).toBeVisible();
  await expect(nav.getByRole("heading", { name: "Content", level: 2 })).toHaveClass("sr-only");
  await expect(sidebar.locator('[data-slot="avatar"]')).toBeVisible();
  await expect(sidebar.getByRole("button", { name: "Sign out" })).toBeVisible();
  await expect(sidebar.getByRole("link", { name: /Site is live/ })).toBeVisible();

  // Tooltip on the right of the hovered item.
  const projects = nav.getByRole("link", { name: "Projects" });
  await projects.hover();
  const tip = page.getByRole("tooltip");
  await expect(tip).toHaveText("Projects");
  const tipBox = (await page.locator('[data-slot="tooltip-content"]').boundingBox())!;
  const projectsBox = (await projects.boundingBox())!;
  expect(tipBox.x).toBeGreaterThanOrEqual(projectsBox.x + projectsBox.width);
  await page.mouse.move(800, 500);

  // Persisted: cookie, server-rendered collapsed HTML (no flash), and still collapsed after reload and navigation.
  const cookie = (await context.cookies(`${prodOrigin}/admin`)).find(
    (c) => c.name === "plinth-admin-sidebar",
  );
  expect(cookie?.value).toBe("collapsed");
  expect(cookie?.path).toBe("/admin");
  expect(cookie?.sameSite).toBe("Lax");
  const html = await (await context.request.get(`${prodOrigin}/admin`)).text();
  expect(html).toMatch(/data-slot="admin-sidebar" data-state="collapsed"/);
  await page.reload();
  await expect(sidebar).toHaveAttribute("data-state", "collapsed");
  expect((await sidebar.boundingBox())!.width).toBe(64);
  await projects.click();
  await expect(page).toHaveURL(`${prodOrigin}/admin/projects`);
  await expect(sidebar).toHaveAttribute("data-state", "collapsed");
  await expect(nav.getByRole("link", { name: "Projects" })).toHaveAttribute("aria-current", "page");

  // Axe clean in the collapsed state, Light and Dark.
  for (const mode of ["light", "dark"] as const) {
    await context.addCookies([{ name: "plinth-mode", value: mode, url: prodOrigin }]);
    await page.reload();
    await expect(sidebar).toHaveAttribute("data-state", "collapsed");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(violations, `axe collapsed ${mode}`).toEqual([]);
  }

  // Below lg the mobile shell is unchanged: no hamburger.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('[data-slot="admin-sidebar-toggle"]')).toBeHidden();
  await expect(sidebar).toBeHidden();
  await page.setViewportSize({ width: 1440, height: 900 });

  // Expand again: back to 256 and the cookie says expanded.
  await topbar.getByRole("button", { name: "Expand sidebar" }).click();
  await expect(sidebar).toHaveAttribute("data-state", "expanded");
  expect((await sidebar.boundingBox())!.width).toBe(256);
  const after = (await context.cookies(`${prodOrigin}/admin`)).find(
    (c) => c.name === "plinth-admin-sidebar",
  );
  expect(after?.value).toBe("expanded");

  await context.close();
});

test.afterAll(() => dbLock.release());
