import { randomBytes } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { eq } from "drizzle-orm";
import {
  expect,
  test,
  type BrowserContext,
  type Locator,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { createAuth } from "../../src/features/auth/server/auth";
import { createTestOwner, totp, type TestOwner } from "../../src/features/auth/testing/owner";
import { createDb, type Db } from "../../src/server/db/client";
import { homepageLayout, user } from "../../src/server/db/schema";
import { HOMEPAGE_LAYOUT_DEFAULTS } from "../../src/server/db/seed";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { e2eAuthSecret, prodOrigin } from "../support/servers";
import { e2eDbLock } from "../support/db-lock";
import { e2eTestDatabaseUrl } from "../support/test-db";
import { declaredValues } from "../support/declared-css";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import {
  sectionsFigma,
  sectionsRowOffsets,
} from "../../src/features/sections/components/sections.figma";

// Hero row: lock, user, arrow-right-02 measured 43 outside the arcs (8 + 3 x 12 = 44); tip: one 18px icon.
const SECTIONS_ICON_BUDGET = 12;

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
  // Start from the default order: a db test (e.g. TST-026) may leave another stored layout on the shared branch.
  await resetLayout();
});

async function resetLayout() {
  await db!
    .insert(homepageLayout)
    .values({ id: 1, sections: HOMEPAGE_LAYOUT_DEFAULTS.map((s) => ({ ...s })), version: 1 })
    .onConflictDoUpdate({
      target: homepageLayout.id,
      set: { sections: HOMEPAGE_LAYOUT_DEFAULTS.map((s) => ({ ...s })) },
    });
}

test.afterAll(async () => {
  if (db) {
    await resetLayout();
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

const themes: E2eTheme[] = [
  { mode: "light", accent: "green" },
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];

async function offset(page: Page, child: Locator, parent: Locator) {
  const [c, p] = [await child.boundingBox(), await parent.boundingBox()];
  return { x: c!.x - p!.x, y: c!.y - p!.y };
}
const near = (a: { x: number; y: number }, b: { x: number; y: number }, what: string) => {
  expect(Math.abs(a.x - b.x), `${what} x: ${a.x} vs Figma ${b.x}`).toBeLessThanOrEqual(0.5);
  expect(Math.abs(a.y - b.y), `${what} y: ${a.y} vs Figma ${b.y}`).toBeLessThanOrEqual(0.5);
};

test("[SEC-010] [SEC-011] [SEC-014] [SEC-015] [SEC-021] desktop /admin/sections matches Figma 91:1178: header, rows, moving state, preview, tip", async ({
  browser,
}, testInfo) => {
  onlyDesktopOrMobile(testInfo, "desktop-1440");
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await signInContext(context);
  const page = await context.newPage();
  await page.goto(`${prodOrigin}/admin/sections`);
  const f = sectionsFigma;
  const hero = page.locator('[data-slot="section-row"][data-section="hero"]');
  const experience = page.locator('[data-slot="section-row"][data-section="experience"]');
  for (const theme of themes) {
    await applyTheme(page, theme);
    await expect(page.getByRole("heading", { name: "Sections & layout", level: 1 })).toBeVisible();
    await expectMatchesFigma(page.locator('[data-slot="sections-header"]'), f.header, theme);
    await expectMatchesFigma(
      page.locator('[data-slot="sections-header-actions"]'),
      f.headerActions,
      theme,
    );
    await expectMatchesFigma(page.locator('[data-slot="sections-save-status"]'), f.autosave, theme);
    await expectMatchesFigma(page.locator('[data-slot="sections-card"]'), f.card, theme);
    await expectMatchesFigma(
      page.locator('[data-slot="sections-list-header"]'),
      f.listHeader,
      theme,
    );
    await expectMatchesFigma(hero, f.row, theme);
    await expectMatchesFigma(
      experience.locator('[data-slot="section-row-body"]'),
      { ...f.row, border: undefined, height: 62 },
      theme,
    );
    await expectMatchesFigma(
      experience,
      { width: 718, height: 63, radius: 0, border: f.row.border },
      theme,
    );
    await expectMatchesFigma(hero.locator('[data-slot="section-handle-locked"]'), f.handle, theme);
    await expectMatchesFigma(
      experience.locator('[data-slot="section-handle"]'),
      { ...f.handle, radius: 4 },
      theme,
    );
    await expectMatchesFigma(hero.locator('[data-slot="section-index"]'), f.index, theme);
    await expectMatchesFigma(hero.locator('[data-slot="section-icon"]'), f.iconTile, theme);
    await expectMatchesFigma(
      hero.locator('[data-slot="section-always-shown"]'),
      f.alwaysShown,
      theme,
    );
    await expectMatchesFigma(hero.locator('[data-slot="button"]'), f.edit, theme);
    await expectMatchesFigma(page.locator('[data-slot="sections-live-preview"]'), f.preview, theme);
    await expectMatchesFigma(
      page.locator('[data-slot="sections-live-preview"] h2'),
      f.previewTitle,
      theme,
    );
    await expectMatchesFigma(page.locator('[data-slot="sections-mini-page"]'), f.miniPage, theme);
    await expectMatchesFigma(page.locator('[data-slot="preview-navbar"]'), f.previewNavbar, theme);
    await expectMatchesFigma(
      page.locator('[data-slot="preview-row"][data-section="hero"]'),
      f.previewHero,
      theme,
    );
    await expectMatchesFigma(
      page.locator('[data-slot="preview-row"]:not([data-section="hero"])').first(),
      f.previewBlock,
      theme,
    );
    await expectMatchesFigma(page.locator('[data-slot="preview-footer"]'), f.previewFooter, theme);
    await expectMatchesFigma(page.locator('[data-slot="sections-tip"]'), f.tip, theme);
    await expectMatchesFigma(page.locator('[data-slot="sections-tip"] svg'), f.tipIcon, theme);
  }
  // Row geometry (Figma x / y inside Row / Hero 91:1349 and Row / Experience 91:1376).
  const o = sectionsRowOffsets;
  near(
    await offset(page, hero.locator('[data-slot="section-handle-locked"]'), hero),
    o.handle,
    "lock",
  );
  near(
    await offset(page, hero.locator('[data-slot="section-index"]'), hero),
    o.index,
    "hero index",
  );
  near(
    await offset(page, hero.locator('[data-slot="section-icon"]'), hero),
    o.iconTile,
    "hero icon",
  );
  near(
    await offset(page, hero.locator('[data-slot="section-always-shown"]'), hero),
    o.alwaysShown,
    "always shown",
  );
  near(await offset(page, hero.locator('[data-slot="button"]'), hero), o.edit, "hero edit");
  near(
    await offset(page, experience.locator('[data-slot="section-handle"]'), experience),
    o.handle,
    "handle",
  );
  near(await offset(page, experience.locator('[role="switch"]'), experience), o.switch, "switch");
  near(await offset(page, experience.locator('[data-slot="button"]'), experience), o.edit, "edit");
  // Header actions sit at the bottom of the 58px header (Figma y 18) and end at its right edge.
  const actionsBox = (await page.locator('[data-slot="sections-header-actions"]').boundingBox())!;
  const headerBox = (await page.locator('[data-slot="sections-header"]').boundingBox())!;
  expect(Math.abs(actionsBox.y - headerBox.y - 18)).toBeLessThanOrEqual(0.5);
  expect(
    Math.abs(actionsBox.x + actionsBox.width - (headerBox.x + headerBox.width)),
  ).toBeLessThanOrEqual(0.5);

  // Moving state: pick up Projects with the keyboard.
  await applyTheme(page, themes[0]!);
  const projects = page.locator('[data-slot="section-row"][data-section="projects"]');
  await page.getByRole("button", { name: "Reorder Projects" }).focus();
  await page.keyboard.press("Space");
  await expect(projects).toHaveAttribute("data-moving", "true");
  await expect(page.getByRole("button", { name: "Reorder Projects" })).toBeFocused();
  await expectMatchesFigma(projects, f.dropSlotRow, themes[0]!);
  const slot = projects.locator('[data-slot="section-drop-slot"]');
  await expectMatchesFigma(slot, f.dropSlot, themes[0]!);
  expect(await declaredValues(slot, "border-width")).toContain("1.5px");
  await expect(slot).toHaveCSS("border-top-style", "dashed");
  await expect(slot).toHaveText(/^Drop here · Projects moves to position \d$/);
  const lifted = projects.locator('[data-slot="section-row-lifted"]');
  await expectMatchesFigma(lifted, f.liftedRow, themes[0]!);
  near(await offset(page, lifted, projects), { x: 13, y: -6 }, "lifted row");
  await expectMatchesFigma(
    page.locator('[data-slot="preview-row"][data-moving="true"]'),
    f.previewMoving,
    themes[0]!,
  );
  // No pixel comparison of the moving state: the lifted row covers most of the drop slot (Figma exports the slot
  // without it), Figma renders the lifted row's interior at #FCFCFC (Shadow/lg drawn under the fill)
  // and the keyboard pick-up shows the focus ring on the handle, which the node does not draw; its box, border,
  // radius, fill and Shadow/lg are strict above, and its content is the row compared in sections-row-hero.
  await page.keyboard.press("Escape");
  await expect(projects).toHaveAttribute("data-moving", "false");

  await expectScreenshotMatchesFigma(hero, "sections-row-hero", {
    iconBudget: SECTIONS_ICON_BUDGET,
  });
  await expectScreenshotMatchesFigma(page.locator('[data-slot="sections-tip"]'), "sections-tip", {
    iconBudget: SECTIONS_ICON_BUDGET,
  });
  await context.close();
});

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

  // Keyboard reorder: pick up Experience (index 0 of N, N = the configurable rows listed), move down once, drop
  // -> saves automatically.
  const configurableRows = page.locator('[data-slot="section-row"]:not([data-section="hero"])');
  await expect(configurableRows).toHaveCount(HOMEPAGE_LAYOUT_DEFAULTS.length);
  const handle = page.getByRole("button", { name: "Reorder Experience" });
  await handle.focus();
  await page.keyboard.press("Space");
  await expect(page.locator('[data-slot="sections-live-preview"]')).toContainText("Moving");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Space");
  await expect(page.locator('[data-slot="sections-save-status"]')).toContainText(
    "Saved automatically",
    {
      timeout: 5000,
    },
  );

  // Toggle GitHub visibility off and wait for autosave.
  await page.getByRole("switch", { name: "Show GitHub contributions on the homepage" }).click();
  await expect(page.locator('[data-slot="sections-save-status"]')).toContainText(
    "Saved automatically",
    {
      timeout: 5000,
    },
  );

  // Pointer drag: drag Testimonials (now third: Projects, Experience, Testimonials) up above Experience.
  const dragHandle = page.getByRole("button", { name: "Reorder Testimonials" });
  const targetRow = page.locator('[data-slot="section-row"][data-section="experience"]');
  const dragBox = (await dragHandle.boundingBox())!;
  const targetBox = (await targetRow.boundingBox())!;
  await page.mouse.move(dragBox.x + dragBox.width / 2, dragBox.y + dragBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(targetBox.x + 20, targetBox.y + 8, { steps: 6 });
  await page.mouse.up();
  await expect(page.locator('[data-slot="sections-save-status"]')).toContainText(
    "Saved automatically",
    {
      timeout: 5000,
    },
  );

  // Reload and assert persisted order + visibility.
  await page.reload();
  const rows = await page
    .locator('[data-slot="section-row"]:not([data-section="hero"])')
    .evaluateAll((els) => els.map((e) => e.getAttribute("data-section")));
  // From the default (SEC-003): Experience moved down one, then Testimonials dragged above Experience.
  expect(rows.slice(0, 4)).toEqual(["projects", "testimonials", "experience", "github"]);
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
  await expect(page.locator('[data-slot="mobile-section-row"][data-section="hero"]')).toContainText(
    "Always shown",
  );
  await expect(page.getByRole("switch", { name: "Show Blog on the homepage" })).toBeVisible();
  await expect(page.locator('a[href="/admin/settings#seo"]')).toBeVisible();
  await expect(page.locator('a[href="/admin/settings#account"]')).toBeVisible();
  // The Messages slice renders the "Contact form" row (ADM-032, MSG-062), between SEO & sharing and Account & security.
  await expect(page.locator('a[href="/admin/settings#contact"]')).toHaveText("Contact form");
  await expect(page.locator('a[href^="/admin/settings#"]').filter({ visible: true })).toHaveText([
    "SEO & sharing",
    "Contact form",
    "Account & security",
  ]);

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
