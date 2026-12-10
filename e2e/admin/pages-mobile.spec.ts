import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  test,
  type Browser,
  type Locator,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { pagesMobileFigma as mf } from "../../src/features/pages/components/admin/pages-admin.figma";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { e2eDbLock } from "../support/db-lock";
import { openFixture, type PublicFixture } from "../support/experience-public";
import { expectMatchesFigma } from "../support/figma-expect";
import { clearPublicPages, seedPublicPages } from "../support/pages-public";
import { prodOrigin } from "../support/servers";
import { e2eTestDatabaseUrl } from "../support/test-db";
import { applyTheme, type E2eTheme } from "../support/theme";

/*
 * The Pages admin at 390 with touch (PGS-050, PGS-051, PGS-111): the Site screen's Pages row, the list as 358-wide
 * cards with the Footer card below, the one-column editor with the Mobile Action Bar. Undrawn (OD-209): strict layer
 * against the `108:5117`, `109:4940` and `109:5477` looks.
 */

test.describe.configure({ mode: "serial", timeout: 120_000 });

const testUrl = e2eTestDatabaseUrl();
const dbLock = e2eDbLock(testUrl);
let fx: PublicFixture | undefined;
let notReady: string | undefined;

const light: E2eTheme = { mode: "light", accent: "green" };
const dark: E2eTheme = { mode: "dark", accent: "green" };
const violet: E2eTheme = { mode: "light", accent: "violet" };
const onlyMobile = (info: TestInfo) =>
  test.skip(info.project.name !== "mobile-390", "runs on mobile-390");

test.beforeAll(async ({ playwright }, info) => {
  if (info.project.name !== "mobile-390") return;
  notReady = await testDbNotReadyReason(testUrl);
  if (notReady) return;
  await dbLock.acquire();
  fx = await openFixture(playwright, testUrl!);
});

test.afterAll(async () => {
  if (fx) {
    await clearPublicPages(fx).catch(() => {});
    await fx.close();
    await dbLock.release();
  }
});

test.beforeEach(async ({}, info) => {
  onlyMobile(info);
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  await seedPublicPages(fx!);
});

async function open(browser: Browser, path: string) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    storageState: await fx!.api.storageState(),
  });
  const page = await context.newPage();
  await page.goto(`${prodOrigin}${path}`);
  return { context, page };
}

const rows = (page: Page) => page.locator('[data-slot="pages-row"]');
const bar = (page: Page) => page.getByTestId("pages-mobile-action-bar");
const leaveDialog = (page: Page) =>
  page.getByRole("dialog").filter({ hasText: "Leave without saving?" });

/** A touch target of at least 44x44: the edges of the 44px square around its centre hit the control. */
async function expectTarget44(locator: Locator, name: string) {
  await locator.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const hits = await locator.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    return [
      [-21.5, 0],
      [21.5, 0],
      [0, -21.5],
      [0, 21.5],
    ].map(([dx, dy]) => {
      const hit = document.elementFromPoint(cx + dx!, cy + dy!);
      return hit === el || el.contains(hit);
    });
  });
  expect(hits, `${name} is at least 44x44`).toEqual([true, true, true, true]);
}

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    const scroller = document.querySelector("main")?.parentElement;
    return {
      doc: doc.scrollWidth - doc.clientWidth,
      main: scroller ? scroller.scrollWidth - scroller.clientWidth : 0,
    };
  });
  expect(overflow).toEqual({ doc: 0, main: 0 });
}

async function editorReady(page: Page) {
  await expect(page.locator('[data-slot="pages-editor"]')).toBeVisible();
  await expect(page.locator('[data-slot="rich-text-document"]').first()).toBeVisible();
}

test("[PGS-050] the Site screen's Pages row opens the list of cards with the Footer card (strict Light, Dark)", async ({
  browser,
}) => {
  const { context, page } = await open(browser, "/admin/site");
  const siteRow = page.getByRole("link", { name: "Pages", exact: true }).last();
  await expect(siteRow).toHaveAttribute("href", "/admin/pages");
  for (const theme of [light, dark]) {
    await applyTheme(page, theme);
    await expect(siteRow).toBeVisible();
    await expectMatchesFigma(siteRow, mf.siteRow, theme);
  }
  await applyTheme(page, light);
  await expectTarget44(siteRow, "Site row");
  await siteRow.tap();
  await expect(page).toHaveURL(/\/admin\/pages$/);
  const header = page.getByRole("banner");
  await expect(header).toContainText("Pages");
  await expect(header.getByRole("link", { name: "Back" })).toHaveAttribute("href", "/admin/site");
  await expect(rows(page)).toHaveCount(4);
  for (const theme of [light, dark]) {
    await applyTheme(page, theme);
    await expect(rows(page).first()).toBeVisible();
    for (let i = 0; i < 4; i += 1) await expectMatchesFigma(rows(page).nth(i), mf.listCard, theme);
    await expectMatchesFigma(page.locator('[data-slot="pages-footer-card"]'), mf.card, theme);
  }
  await applyTheme(page, light);
  await expect(rows(page).first()).toBeVisible();
  // The Footer card sits below the list in one column.
  const listBox = (await page.locator('[data-slot="pages-list-card"]').boundingBox())!;
  const footerBox = (await page.locator('[data-slot="pages-footer-card"]').boundingBox())!;
  expect(footerBox.y).toBeGreaterThan(listBox.y + listBox.height);
  expect(Math.round(footerBox.x)).toBe(16);
  for (let i = 0; i < 4; i += 1) {
    await expectTarget44(rows(page).nth(i).locator('[data-slot="pages-row-edit"]'), `edit ${i}`);
    await expectTarget44(rows(page).nth(i).locator('[data-slot="pages-row-name"]'), `row ${i}`);
  }
  // A disabled button takes no hits: an edit enables Save footer, then the field is put back.
  const holder = page.getByLabel("Copyright name");
  await holder.fill("Rivera Studio");
  await expectTarget44(page.getByRole("button", { name: "Save footer" }), "Save footer");
  await holder.fill("");
  await expectNoHorizontalOverflow(page);
  // The whole card opens the editor: a tap on the path line lands on the name link stretched over the card.
  await rows(page).nth(1).locator('[data-slot="pages-row-path"]').tap({ force: true });
  await expect(page).toHaveURL(/\/admin\/pages\/privacy$/);
  await context.close();
});

test("[PGS-051] the editor is one column with the Mobile Action Bar; the keyboard never covers the field", async ({
  browser,
}) => {
  const { context, page } = await open(browser, "/admin/pages/about");
  await editorReady(page);
  await expect(page.getByRole("banner")).toContainText("About");
  const cards = [
    "pages-content-card",
    "pages-sections-card",
    "pages-visibility-card",
    "pages-sharing-card",
  ];
  let lastBottom = 0;
  for (const slot of cards) {
    const box = (await page.getByTestId(slot).boundingBox())!;
    expect(Math.round(box.x), `${slot} x`).toBe(16);
    expect(Math.round(box.width), `${slot} width`).toBe(358);
    expect(box.y).toBeGreaterThan(lastBottom);
    lastBottom = box.y + box.height;
  }
  await expect(page.getByTestId("pages-save-bar")).toBeHidden();
  await expect(page.locator('[data-slot="mobile-tab-bar"]')).toHaveCount(0);
  for (const theme of [light, dark, violet]) {
    await applyTheme(page, theme);
    await editorReady(page);
    for (const slot of cards) await expectMatchesFigma(page.getByTestId(slot), mf.card, theme);
    await expectMatchesFigma(
      bar(page).locator('[data-slot="mobile-action-bar"]'),
      mf.actionBar,
      theme,
    );
  }
  await applyTheme(page, light);
  await expectNoHorizontalOverflow(page);
  // The rich text editor's mobile toolbar fits the column.
  const toolbar = page.locator('[data-slot="rich-text-toolbar"]').first();
  await expect(toolbar).toBeVisible();
  const tb = (await toolbar.boundingBox())!;
  expect(tb.x + tb.width).toBeLessThanOrEqual(374);

  // Save from the action bar (PGS-034 rules).
  const save = bar(page).getByRole("button", { name: "Save changes" });
  await expect(save).toBeDisabled();
  await page.getByRole("switch", { name: "Education" }).tap();
  await expect(bar(page)).toContainText("Unsaved changes · 1 field");
  await expectTarget44(save, "Save changes");
  await save.tap();
  await expect(page.getByText("Page saved")).toBeVisible();
  const saved = await (await fx!.api.get(`${prodOrigin}/api/admin/pages/about`)).json();
  expect(saved.page.options.showEducation).toBe(false);

  // The leave dialog from the app bar's Back (PGS-035 rules).
  await page.getByLabel("Meta title").fill("Short");
  await page.getByRole("banner").getByRole("link", { name: "Back" }).tap();
  await expect(leaveDialog(page)).toContainText("You changed 1 field on this page.");
  await leaveDialog(page).getByRole("button", { name: "Keep editing" }).tap();

  // The keyboard opens: 300px of the screen are gone; the focused field is scrolled above the docked bar.
  await page.setViewportSize({ width: 390, height: 544 });
  const field = page.getByLabel("Meta description");
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.locator("main").evaluate((el) => el.parentElement?.scrollTo(0, 0));
  await field.focus();
  await expect
    .poll(async () => {
      const f = (await field.boundingBox())!;
      const b = (await bar(page).boundingBox())!;
      return f.y >= 0 && f.y + f.height <= b.y;
    })
    .toBe(true);
  await context.close();
});

test("[PGS-111] axe at 390: the list with the Footer card, the editors, the Not found editor and the leave dialog (Light and Dark)", async ({
  browser,
}) => {
  const { context, page } = await open(browser, "/admin/pages");
  await expect(rows(page)).toHaveCount(4);
  // Each screen is checked once it has settled (its one h1 rendered, no loading boundary left): a loading boundary
  // still on screen has no h1.
  const axe = async (include?: string) => {
    await expect(page.locator('[role="status"][aria-busy="true"]')).toHaveCount(0);
    await expect(page.locator("h1")).toHaveCount(1);
    const builder = new AxeBuilder({ page });
    return (include ? builder.include(include) : builder).analyze();
  };
  for (const theme of [light, dark]) {
    await applyTheme(page, theme);
    await page.goto(`${prodOrigin}/admin/pages`);
    await expect(rows(page)).toHaveCount(4);
    expect((await axe()).violations).toEqual([]);
    for (const key of ["about", "privacy", "terms"]) {
      await page.goto(`${prodOrigin}/admin/pages/${key}`);
      await editorReady(page);
      expect((await axe()).violations).toEqual([]);
    }
    await page.goto(`${prodOrigin}/admin/pages/not_found`);
    await expect(page.locator('[data-slot="pages-editor"]')).toBeVisible();
    expect((await axe()).violations).toEqual([]);
    await page.getByLabel("Title", { exact: true }).fill("x");
    await page.getByRole("banner").getByRole("link", { name: "Back" }).tap();
    await expect(leaveDialog(page)).toBeVisible();
    expect((await axe('[role="dialog"]')).violations).toEqual([]);
    await leaveDialog(page).getByRole("button", { name: "Discard changes" }).tap();
    await expect(rows(page)).toHaveCount(4);
  }
  await context.close();
});
