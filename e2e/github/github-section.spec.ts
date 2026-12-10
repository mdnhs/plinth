import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page, type TestInfo } from "@playwright/test";
import {
  FIGMA_LEVEL_COLUMNS,
  FIGMA_LOGIN,
  FIGMA_MONTH_LABELS,
} from "../../src/features/github/__tests__/support/figma-calendar";
import {
  cellFigma,
  contentOf,
  githubErrorFigma,
  githubLoadingFigma,
  githubSectionFigma,
  gridXOf,
  type Width,
} from "../../src/features/github/components/public/github-public.figma";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { e2eDbLock } from "../support/db-lock";
import {
  expectPageStripes,
  openFixture,
  setPageTheme,
  type PublicFixture,
} from "../support/experience-public";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { setGithubState } from "../support/github-fixture";
import {
  GITHUB_SECTION,
  clearGithubHome,
  openGithubHome,
  revalidateGithub,
  seedGithubHome,
} from "../support/github-public";
import { prodOrigin } from "../support/servers";
import { e2eTestDatabaseUrl } from "../support/test-db";
import type { E2eTheme } from "../support/theme";

/*
 * The home GitHub section (GHB-060..GHB-068) against the production server on the test branch: the Figma rows at the
 * four widths (strict and pixel layers) with the drawn calendar (the fixture of `34:251`, total 1045), the loading
 * `56:374` and error `56:752` frames (pixel layer at 1920, strict at every width), the scroller at 768 and 390, the
 * Retry against the real public route, the empty account and a failure after a stored calendar. No readable token is
 * ever stored (the loading and error states store one the server cannot decrypt), so no request can reach GitHub.
 * Data rules run once, at 1440.
 */

test.describe.configure({ mode: "serial", timeout: 120_000 });

const testUrl = e2eTestDatabaseUrl();
const dbLock = e2eDbLock(testUrl);
let fx: PublicFixture | undefined;
let notReady: string | undefined;

const WIDTHS = {
  "desktop-1920": 1920,
  "desktop-1440": 1440,
  "tablet-768": 768,
  "mobile-390": 390,
} as const;
const widthOf = (info: TestInfo): Width => WIDTHS[info.project.name as keyof typeof WIDTHS];
const once = (info: TestInfo) => test.skip(widthOf(info) !== 1440, "data rule, once at 1440");
const light: E2eTheme = { mode: "light", accent: "green" };
const dark: E2eTheme = { mode: "dark", accent: "green" };
const violet: E2eTheme = { mode: "light", accent: "violet" };

test.beforeAll(() => dbLock.acquire());
test.beforeAll(async ({ playwright }) => {
  notReady = await testDbNotReadyReason(testUrl);
  if (notReady) return;
  fx = await openFixture(playwright, testUrl!);
});
test.afterAll(async () => {
  if (fx) {
    await clearGithubHome(fx).catch(() => {});
    await fx.close();
  }
  await dbLock.release();
});
test.beforeEach(async ({}, info) => {
  test.skip(!widthOf(info), "page viewports");
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
});

const slot = (page: Page, name: string) => page.locator(`#github [data-slot="${name}"]`);
const cells = (page: Page) => page.locator('#github [data-slot="heatmap-cell"][data-date]');

/** The box of `el` relative to `base` (CSS px). */
async function offsetOf(el: Locator, base: Locator) {
  const [a, b] = [(await el.boundingBox())!, (await base.boundingBox())!];
  return { x: a.x - b.x, y: a.y - b.y, right: a.x + a.width - b.x, width: a.width };
}

/** The strict layer of the rows and the ready card at one width, in one theme. */
async function strictReady(page: Page, w: Width, theme: E2eTheme) {
  const f = githubSectionFigma(w);
  await expectMatchesFigma(slot(page, "github-header-row"), f.headerRow, theme);
  await expectMatchesFigma(slot(page, "github-header-inner"), f.headerInner, theme);
  const header = slot(page, "section-header");
  await expectMatchesFigma(header, f.sectionHeader, theme);
  await expectMatchesFigma(header.locator("h2"), f.title, theme);
  await expectMatchesFigma(header.locator("p").first(), f.suffix, theme);
  await expectMatchesFigma(header.locator("p").nth(1), f.subtitle, theme);
  await expectMatchesFigma(slot(page, "github-content-inner"), f.contentInner, theme);
  await expectMatchesFigma(slot(page, "github-section"), f.section, theme);
  await expectMatchesFigma(slot(page, "github-body"), f.body, theme);
  const card = slot(page, "contribution-card");
  await expectMatchesFigma(card, f.card, theme);
  await expectMatchesFigma(slot(page, "month-labels"), f.monthLabels, theme);
  await expectMatchesFigma(slot(page, "heatmap-grid"), f.grid, theme);
  await expectMatchesFigma(slot(page, "github-footer"), f.footer, theme);
  await expectMatchesFigma(slot(page, "github-total"), f.total, theme);
  await expectMatchesFigma(slot(page, "heatmap-legend"), f.legend, theme);
  for (const level of [0, 1, 2, 3, 4] as const) {
    const values = cellFigma(level).cell;
    await expectMatchesFigma(
      cells(page)
        .and(page.locator(`[data-level="${level}"]`))
        .first(),
      values,
      theme,
    );
    await expectMatchesFigma(
      slot(page, "heatmap-swatch").and(page.locator(`[data-level="${level}"]`)),
      values,
      theme,
    );
  }
  // Offsets inside the card: the labels 19 down, the grid 12 below them (latest weeks at the right edge where the
  // grid is wider than the card), the footer 12 below the grid, the legend at the right end (or under the total).
  const grid = slot(page, "heatmap-grid");
  const at = await offsetOf(grid, card);
  expect(Math.abs(at.x - gridXOf(w)), `grid x ${at.x}`).toBeLessThanOrEqual(0.5);
  expect(Math.abs(at.y - (19 + 16 + 12)), `grid y ${at.y}`).toBeLessThanOrEqual(0.5);
  const labels = await offsetOf(slot(page, "month-labels"), card);
  expect(Math.abs(labels.x - gridXOf(w))).toBeLessThanOrEqual(0.5);
  expect(Math.abs(labels.y - 19)).toBeLessThanOrEqual(0.5);
  const footer = await offsetOf(slot(page, "github-footer"), card);
  expect(Math.abs(footer.x - 19)).toBeLessThanOrEqual(0.5);
  expect(Math.abs(footer.y - (19 + 16 + 12 + 102 + 12))).toBeLessThanOrEqual(0.5);
  const legend = await offsetOf(slot(page, "heatmap-legend"), slot(page, "github-footer"));
  if (w === 390) {
    expect(Math.abs(legend.x)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(legend.y - 26)).toBeLessThanOrEqual(1);
  } else {
    expect(Math.abs(legend.right - (contentOf(w) - 38))).toBeLessThanOrEqual(0.5);
  }
}

test("[GHB-061] the ready section matches the Figma rows and card at this width (strict layer)", async ({
  page,
}, info) => {
  const w = widthOf(info);
  await seedGithubHome(fx!, "ready");
  await openGithubHome(page);
  await strictReady(page, w, light);
  const inner = (await slot(page, "github-content-inner").boundingBox())!;
  expect(Math.round(inner.x)).toBe(w >= 1440 ? (w - 896) / 2 : 0);
  if (w >= 1440) await expectPageStripes(page, w);
});

test("[GHB-061] the ready header and content rows match the Figma frame pixels", async ({
  page,
}) => {
  await seedGithubHome(fx!, "ready");
  await openGithubHome(page);
  await expectScreenshotMatchesFigma(slot(page, "section-header"), "github-home-header");
  await expectScreenshotMatchesFigma(slot(page, "github-section"), "github-home-content");
});

test("[GHB-061] the section passes the strict layer in Dark and in the violet accent; the heat ramp follows the accent", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "1440 and 390");
  await seedGithubHome(fx!, "ready");
  await openGithubHome(page);
  await setPageTheme(page, "dark", "green");
  await strictReady(page, w, dark);
  await setPageTheme(page, "light", "violet");
  await strictReady(page, w, violet);
  const fills = () =>
    page.evaluate(() =>
      [0, 1, 2, 3, 4].map(
        (level) =>
          getComputedStyle(
            document.querySelector(`#github [data-slot="heatmap-cell"][data-level="${level}"]`)!,
          ).backgroundColor,
      ),
    );
  const inViolet = await fills();
  await setPageTheme(page, "light", "green");
  const inGreen = await fills();
  expect(inGreen[0]).toEqual(inViolet[0]);
  for (const level of [1, 2, 3, 4]) expect(inGreen[level]).not.toEqual(inViolet[level]);
});

test("[GHB-062] the month labels sit over the drawn columns of 34:239..34:250", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1920 && w !== 390, "1920 and 390");
  await seedGithubHome(fx!, "ready");
  await openGithubHome(page);
  const row = slot(page, "month-labels");
  const labels = row.locator('[data-slot="month-label"]');
  await expect(labels).toHaveText(FIGMA_MONTH_LABELS.map((m) => m.label));
  for (const [i, { x }] of FIGMA_MONTH_LABELS.entries()) {
    const at = await offsetOf(labels.nth(i), row);
    expect(Math.abs(at.x - x), `${FIGMA_MONTH_LABELS[i]!.label} x ${at.x}`).toBeLessThanOrEqual(
      0.5,
    );
    expect(Math.abs(at.y)).toBeLessThanOrEqual(0.5);
  }
  // The cells carry the drawn levels in column order.
  expect(
    (await cells(page).evaluateAll((els) => els.map((e) => e.getAttribute("data-level")))).join(""),
  ).toBe(FIGMA_LEVEL_COLUMNS.join(""));
});

test("[GHB-060] header suffix, the #github anchor, the navbar and footer menu items", async ({
  page,
}, info) => {
  once(info);
  await seedGithubHome(fx!, "ready");
  await openGithubHome(page);
  const order = await page.evaluate(() =>
    [...document.querySelectorAll("main > section:not(#contact)")].map((s) => s.id),
  );
  expect(order).toEqual(["hero", "github"]);
  await expect(page.locator("#github")).toHaveClass(/scroll-mt-14/);
  await expect(page.locator("#github h2")).toHaveText(GITHUB_SECTION.title);
  const header = slot(page, "section-header");
  await expect(header.locator("p").first()).toHaveText(`· @${FIGMA_LOGIN}`);
  await expect(header.locator("p").nth(1)).toHaveText(GITHUB_SECTION.intro);
  const navLink = page.locator('[data-slot="home-navbar"] a[href="#github"]').first();
  await expect(navLink).toHaveText("GitHub");
  const footerLink = page.locator('[data-slot="site-footer-menu"] a', { hasText: "GitHub" });
  await expect(footerLink).toHaveCount(1);
  expect(await footerLink.getAttribute("href")).toMatch(/#github$/);
  // The anchor: `/#github` lands with the section under the sticky navbar's 56px scroll margin.
  await page.goto(`${prodOrigin}/#github`);
  await expect
    .poll(async () => Math.abs((await page.locator("#github").boundingBox())!.y - 56))
    .toBeLessThanOrEqual(1);
});

test("[GHB-063] the card is a figure with one labelled img grid, hidden cells and the footer caption; axe clean", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "1440 and 390");
  await seedGithubHome(fx!, "ready");
  await openGithubHome(page);
  const figure = page.locator("#github figure");
  await expect(figure.getByRole("img")).toHaveAccessibleName(
    "1045 contributions in the last year on GitHub",
  );
  await expect(figure.locator("figcaption")).toContainText("1045 contributions in the last year");
  expect(await cells(page).count()).toBe(366);
  expect(
    await page
      .locator('#github [data-slot="heatmap-cell"]')
      .evaluateAll((els) =>
        els.every((e) => e.getAttribute("aria-hidden") === "true" && !e.hasAttribute("title")),
      ),
  ).toBe(true);
  // No tooltip on hover (OD-272).
  await cells(page).last().hover();
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  for (const mode of ["light", "dark"] as const) {
    await setPageTheme(page, mode, "green");
    const result = await new AxeBuilder({ page }).include("#github").analyze();
    expect(result.violations, `${mode}: ${JSON.stringify(result.violations, null, 1)}`).toEqual([]);
  }
});

test("[GHB-064] at 768 and 390 the scroller starts at the latest weeks, scrolls with the arrow keys and the page does not scroll sideways", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 768 && w !== 390, "768 and 390");
  await seedGithubHome(fx!, "ready");
  await openGithubHome(page);
  const scroller = page.getByRole("region", {
    name: "Contribution calendar, scroll for earlier weeks",
  });
  await expect(scroller).toHaveAttribute("tabindex", "0");
  const card = slot(page, "contribution-card");
  const lastDay = cells(page).last();
  // The latest week ends 19px inside the card's right edge, as drawn (390: grid at x -461; 768: -107).
  const last = await offsetOf(lastDay, card);
  const lastColumnRight = gridXOf(w) + 792;
  expect(
    Math.abs(last.right - lastColumnRight),
    `last cell right ${last.right}`,
  ).toBeLessThanOrEqual(0.5);
  // The earliest weeks are out of view to the left.
  const first = await offsetOf(cells(page).first(), card);
  expect(first.x).toBeLessThan(0);
  const page0 = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    width: window.innerWidth,
  }));
  expect(page0.scroll).toBeLessThanOrEqual(page0.width);
  // Keyboard: focused, the arrow keys move the calendar.
  await scroller.focus();
  await expect(scroller).toBeFocused();
  const before = (await offsetOf(slot(page, "heatmap-grid"), card)).x;
  for (let i = 0; i < 5; i += 1) await page.keyboard.press("ArrowLeft");
  await expect
    .poll(async () => (await offsetOf(slot(page, "heatmap-grid"), card)).x)
    .toBeGreaterThan(before);
  for (let i = 0; i < 80; i += 1) await page.keyboard.press("ArrowLeft");
  // At the start the first week sits 19px inside the card's left edge.
  await expect.poll(async () => Math.round((await offsetOf(cells(page).first(), card)).x)).toBe(19);
  const after = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  );
  expect(after).toBe(true);
});

test("[GHB-065] the pending section shows the loading frame at the content width (strict layer)", async ({
  page,
}, info) => {
  const w = widthOf(info);
  await seedGithubHome(fx!, "pending");
  await openGithubHome(page);
  const f = githubLoadingFigma(w);
  const card = slot(page, "github-loading");
  await expect(card).toHaveAttribute("aria-busy", "true");
  await expectMatchesFigma(card, f.card, light);
  await expectMatchesFigma(slot(page, "heatmap-skeleton"), f.skeleton, light);
  await expectMatchesFigma(slot(page, "skeleton-cell").first(), f.skeletonCell, light);
  await expectMatchesFigma(slot(page, "github-footer"), f.footer, light);
  await expectMatchesFigma(slot(page, "skeleton-bar").first(), f.barStart, light);
  await expectMatchesFigma(slot(page, "skeleton-bar").nth(1), f.barEnd, light);
  await expect(slot(page, "skeleton-cell")).toHaveCount(371);
  await expect(card).toHaveAttribute("role", "status");
  // The only text is the visually hidden status (no counts, no legend values).
  expect(((await card.textContent()) ?? "").trim()).toBe("Loading contributions");
  await expect(page.locator("#github figure")).toHaveCount(0);
  const skeleton = await offsetOf(slot(page, "heatmap-skeleton"), card);
  expect(Math.abs(skeleton.x - gridXOf(w))).toBeLessThanOrEqual(0.5);
  expect(Math.abs(skeleton.y - 19)).toBeLessThanOrEqual(0.5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test("[GHB-065] the loading card matches the 56:374 pixels", async ({ page }, info) => {
  test.skip(widthOf(info) !== 1920, "drawn at 1920");
  await seedGithubHome(fx!, "pending");
  await openGithubHome(page);
  const card = slot(page, "github-loading");
  // The state frame is drawn 896 wide without the column borders, so its card is 832 (the page's is 830, asserted by
  // the strict layer): widen the card to the drawn box for the pixel comparison only.
  await card.evaluate((el) => {
    (el as HTMLElement).style.width = "832px";
    // The body clips at the 830 content width; let the widened card show its right edge.
    (el.parentElement as HTMLElement).style.overflow = "visible";
  });
  await expectScreenshotMatchesFigma(card, "github-loading");
});

test("[GHB-066] the error section shows the error frame at the content width (strict layer)", async ({
  page,
}, info) => {
  const w = widthOf(info);
  await seedGithubHome(fx!, "error");
  await openGithubHome(page);
  const f = githubErrorFigma(w);
  const card = slot(page, "github-error");
  await expectMatchesFigma(card, f.card, light);
  await expectMatchesFigma(card.locator("h3"), f.title, light);
  await expectMatchesFigma(card.locator("p"), f.body, light);
  await expectMatchesFigma(slot(page, "github-error-actions"), f.actions, light);
  await expectMatchesFigma(slot(page, "github-retry"), f.retry, light);
  await expectMatchesFigma(slot(page, "github-profile-link"), f.link, light);
  // The drawn dashes (6px, fitted per side, one per corner arc) over a transparent 1px border.
  await expect(card.locator('[data-slot="github-error-corner"]')).toHaveCount(4);
  const outline = await card.evaluate((el) => {
    const s = getComputedStyle(el);
    const top = el.querySelector<HTMLElement>('[data-slot="github-error-dashes"]')!;
    return {
      width: s.borderTopWidth,
      color: s.borderTopColor,
      dashes: getComputedStyle(top).backgroundImage,
      height: top.getBoundingClientRect().height,
    };
  });
  expect(outline.width).toBe("1px");
  expect(outline.color).toBe("rgba(0, 0, 0, 0)");
  expect(outline.height).toBe(1);
  expect(outline.dashes).toContain("linear-gradient");
  await expect(card.locator("h3")).toHaveText("Couldn't load contributions right now");
  await expect(card.locator("p")).toHaveText(
    "GitHub may be rate-limiting requests. Try again in a moment.",
  );
  const link = slot(page, "github-profile-link");
  await expect(link).toHaveAttribute("href", `https://github.com/${FIGMA_LOGIN}`);
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  // No failure code or configuration detail reaches the public page (OD-270).
  const html = await page.content();
  expect(html).not.toContain("bad_credentials");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test("[GHB-066] the error card matches the 56:752 pixels", async ({ page }, info) => {
  test.skip(widthOf(info) !== 1920, "drawn at 1920");
  await seedGithubHome(fx!, "error");
  await openGithubHome(page);
  const card = slot(page, "github-error");
  // As the loading card: the drawn card is 832 wide (see above).
  await card.evaluate((el) => {
    (el as HTMLElement).style.width = "832px";
    // The body clips at the 830 content width; let the widened card show its right edge.
    (el.parentElement as HTMLElement).style.overflow = "visible";
  });
  await expectScreenshotMatchesFigma(card, "github-error", { iconBudget: 12 });
});

test("[GHB-066] Retry posts to the public refresh route and reloads the page", async ({
  page,
}, info) => {
  once(info);
  await seedGithubHome(fx!, "error");
  await openGithubHome(page);
  await page.evaluate(() => {
    (window as unknown as { beforeRetry: boolean }).beforeRetry = true;
  });
  // The real route answers; the test only records the exchange on its way through (the reload drops the body).
  const seen: { status: number; body: unknown; postData: string | null }[] = [];
  await page.route(`${prodOrigin}/api/github/refresh`, async (route) => {
    const response = await route.fetch();
    seen.push({
      status: response.status(),
      body: await response.json(),
      postData: route.request().postData(),
    });
    await route.fulfill({ response });
  });
  const reloaded = page.waitForEvent("load");
  await slot(page, "github-retry").click();
  await reloaded;
  // The stored token cannot be decrypted: the refresh makes no request, keeps the recorded failure and the state stays
  // "error" (GHB-023).
  expect(seen).toEqual([{ status: 200, body: { state: "error" }, postData: null }]);
  expect(
    await page.evaluate(() => (window as unknown as { beforeRetry?: boolean }).beforeRetry),
  ).toBeUndefined();
  await expect(slot(page, "github-error")).toBeVisible();
});

test("[GHB-065] a username without a stored token and without a calendar shows no section, link or stat (OD-269 amended)", async ({
  page,
}, info) => {
  once(info);
  await seedGithubHome(fx!, "ready");
  // Remove the calendar: the username stays, no token is stored.
  await setGithubState(fx!.db, { username: FIGMA_LOGIN, token: null, snapshot: null });
  await revalidateGithub(fx!.api);
  await expect(async () => {
    await page.goto(`${prodOrigin}/`);
    await expect(page.locator("#github")).toHaveCount(0, { timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
  await expect(page.locator('[data-slot="home-navbar"] a[href="#github"]')).toHaveCount(0);
  await expect(page.locator('[data-slot="github-loading"]')).toHaveCount(0);
  await expect(page.locator("#hero")).not.toContainText("GitHub contributions this year");
});

test("[GHB-067] an empty account shows every cell at L0, '0 contributions in the last year' and no hero stat", async ({
  page,
}, info) => {
  once(info);
  await seedGithubHome(fx!, "zero");
  await openGithubHome(page);
  expect(await cells(page).count()).toBe(366);
  expect(
    await cells(page).evaluateAll((els) => els.every((e) => e.getAttribute("data-level") === "0")),
  ).toBe(true);
  await expectMatchesFigma(cells(page).first(), cellFigma(0).cell, light);
  await expect(slot(page, "github-total")).toHaveText("0 contributions in the last year");
  await expect(page.locator("#hero")).not.toContainText("GitHub contributions this year");
});

test("[GHB-068] a failed refresh after a stored calendar keeps showing the calendar, with no error banner", async ({
  page,
}, info) => {
  once(info);
  await seedGithubHome(fx!, "ready-after-failure");
  await openGithubHome(page);
  await expect(slot(page, "contribution-card")).toBeVisible();
  await expect(slot(page, "github-error")).toHaveCount(0);
  await expect(slot(page, "github-total")).toHaveText("1045 contributions in the last year");
  expect(await cells(page).count()).toBe(366);
});
