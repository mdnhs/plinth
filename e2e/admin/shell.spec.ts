import { randomBytes } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { eq } from "drizzle-orm";
import { expect, test, type BrowserContext, type TestInfo } from "@playwright/test";
import { createAuth } from "../../src/features/auth/server/auth";
import { createTestOwner, totp, type TestOwner } from "../../src/features/auth/testing/owner";
import { createDb, type Db } from "../../src/server/db/client";
import { techStackGroups, user } from "../../src/server/db/schema";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { prodOrigin, e2eAuthSecret } from "../support/servers";
import { e2eDbLock } from "../support/db-lock";
import { clearExperienceThroughApi } from "../support/experience-reset";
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

test.beforeEach(async ({ playwright }, testInfo) => {
  onlyOnce(testInfo);
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  // Experience is built (EXP-078 shows a count when published roles exist). Roles left by other specs (the sample
  // roles of overview/profile) would add one, and the count is a cached read: a direct row delete would leave it
  // stale, so the roles are removed through the API, which revalidates it.
  const request = await playwright.request.newContext();
  const headers = { origin: prodOrigin, "x-forwarded-for": ip() };
  await request.post(`${prodOrigin}/api/auth/sign-in/email`, {
    headers,
    data: { email: owner!.email, password: owner!.password },
  });
  await request.post(`${prodOrigin}/api/auth/two-factor/verify-totp`, {
    headers,
    data: { code: totp(owner!.secret) },
  });
  await clearExperienceThroughApi(request);
  await request.dispose();
  // The sample tech stack (left by specs that seed the sample) would add a Tech stack count (TEC-076); that count is
  // an uncached admin read, so deleting the groups (their technologies cascade) is enough.
  await db?.delete(techStackGroups);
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

  // No counts on the slices not built yet (ADM-012); built slices feed their own counts. No unread badge.
  for (const name of ["Blog", "Messages"]) {
    await expect(
      sidebar.getByRole("link", { name }).locator('[data-slot="nav-count"]'),
    ).toHaveCount(0);
  }
  await expect(sidebar.locator('[data-slot="nav-unread"]')).toHaveCount(0);

  // Navigate to an unbuilt slice placeholder route (ADM-012); Experience, Projects and Education are built,
  // Blog is not yet.
  await sidebar.getByRole("link", { name: "Blog" }).click();
  await expect(page).toHaveURL(`${prodOrigin}/admin/blog`);
  await expect(page.getByRole("heading", { name: "Blog", level: 1 })).toBeVisible();
  await expect(page.locator('[data-slot="admin-empty-slot"]')).toBeVisible();
  await expect(sidebar.getByRole("link", { name: "Blog" })).toHaveAttribute("aria-current", "page");
  await expect(topbar.getByText("Content")).toBeVisible();
  await expect(topbar.getByText("Blog")).toBeVisible();

  // Sticky check on scroll (ADM-015)
  await page.evaluate(() => window.scrollBy(0, 200));
  expect((await sidebar.boundingBox())!.y).toBe(0);
  expect((await topbar.boundingBox())!.y).toBe(0);

  // Keyboard ⌘K / Ctrl+K opens the Search Card; typing and Enter jump to a page (ADM-028, OD-124)
  await page.keyboard.press("Control+k");
  const searchInput = topbar.getByRole("combobox", { name: "Search or jump to admin pages" });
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

test("[ADM-025] [ADM-026] [ADM-027] [ADM-028] topbar Search Card rests in the 64px bar, opens as a popover over the content with recent pages, keyboard and axe", async ({
  browser,
}) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await signInContext(context);
  const page = await context.newPage();

  // Visit two pages so they are the recents (newest first).
  await page.goto(`${prodOrigin}/admin/seo`);
  await page.goto(`${prodOrigin}/admin`);
  const topbar = page.locator('[data-slot="admin-topbar"]');
  const card = topbar.locator('[data-slot="search-card"]');
  const input = topbar.getByRole("combobox", { name: "Search or jump to admin pages" });
  const main = page.getByRole("main");
  await expect(input).toBeVisible();

  // Rest: a 300x50 pill centred in the 64px bar, in the search slot (ADM-025).
  const barBox = (await topbar.boundingBox())!;
  const slotBox = (await topbar.locator('[data-slot="admin-topbar-search"]').boundingBox())!;
  await expect(card).toHaveCSS("opacity", "1"); // the card's entrance fade has settled
  const rest = (await card.boundingBox())!;
  expect(barBox.height).toBe(64);
  expect(rest.width).toBeCloseTo(300, 2);
  expect(rest.height).toBeCloseTo(50, 2);
  expect(rest.x).toBeCloseTo(slotBox.x, 2);
  expect(rest.y - barBox.y).toBeCloseTo(7, 2);
  const mainY = (await main.boundingBox())!.y;
  expect(await page.evaluate(() => localStorage.getItem("plinth-admin-recent"))).toBe(
    JSON.stringify(["/admin", "/admin/seo"]),
  );

  // Open with the shortcut from the page body: a 420-wide popover over the content; nothing moves (ADM-025).
  await page.locator("body").click({ position: { x: 700, y: 400 } });
  await page.keyboard.press("ControlOrMeta+k");
  await expect(input).toBeFocused();
  await expect(input).toHaveAttribute("aria-expanded", "true");
  await expect.poll(async () => (await card.boundingBox())!.width).toBe(420);
  // Bar 50 + "Recent" head 40 + two rows of 68 + foot 6 + chips 64 + the panel's 2px border.
  await expect.poll(async () => Math.round((await card.boundingBox())!.height)).toBe(298);
  const open = (await card.boundingBox())!;
  expect((await topbar.boundingBox())!.height).toBe(64);
  expect((await main.boundingBox())!.y).toBe(mainY);
  expect(open.x + open.width / 2).toBeCloseTo(slotBox.x + slotBox.width / 2, 0);
  // The card paints above the content below the bar (z-50 inside the z-40 topbar).
  const onTop = await page.evaluate(
    ({ x, y }) => Boolean(document.elementFromPoint(x, y)?.closest('[data-slot="search-card"]')),
    { x: open.x + open.width / 2, y: open.y + open.height - 30 },
  );
  expect(onTop).toBe(true);

  // Recent pages, newest first; chips are the nav groups (ADM-026).
  const listbox = page.getByRole("listbox", { name: "Recent" });
  await expect(listbox.getByRole("option")).toHaveText([/Overview/, /SEO/]);
  for (const group of ["Content", "Inbox", "Site"]) {
    await expect(card.getByRole("button", { name: `Remove ${group}` })).toBeVisible();
  }

  // Hover: the trash button and its tooltip (ADM-027).
  await listbox.getByRole("option", { name: "SEO" }).hover();
  const trash = card.locator('button[aria-label="Remove SEO"]');
  await expect(trash).toHaveCSS("opacity", "1");
  await trash.hover();
  await expect(card.getByText("Remove", { exact: true })).toBeVisible();

  // Keyboard: arrows move the highlight, Escape clears then closes and returns focus (ADM-028).
  await input.focus();
  await page.keyboard.press("ArrowDown");
  const first = listbox.getByRole("option", { name: "Overview" });
  await expect(input).toHaveAttribute("aria-activedescendant", (await first.getAttribute("id"))!);
  await page.keyboard.type("zzz");
  await expect(card.getByText("No pages match “zzz”")).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "No pages found" })).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(input).toHaveValue("");
  await expect(input).toHaveAttribute("aria-expanded", "true");

  // axe with the card open, Light and Dark (theme="inherit" follows html.dark).
  for (const mode of ["light", "dark"] as const) {
    await context.addCookies([{ name: "plinth-mode", value: mode, url: prodOrigin }]);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await input.click();
    await expect(page.getByRole("listbox")).toBeVisible();
    await expect
      .poll(() => card.evaluate((el) => getComputedStyle(el).backgroundColor))
      .toBe(mode === "dark" ? "rgb(22, 22, 25)" : "rgb(248, 248, 249)");
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(violations, `axe open search ${mode}`).toEqual([]);
  }

  // Escape closes; a press outside closes; Enter on a match navigates.
  await page.keyboard.press("Escape");
  await expect(input).toHaveAttribute("aria-expanded", "false");
  await input.click();
  await page.mouse.click(700, 600);
  await expect(input).toHaveAttribute("aria-expanded", "false");
  await page.keyboard.press("ControlOrMeta+k");
  await page.keyboard.type("experience");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`${prodOrigin}/admin/experience`);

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
