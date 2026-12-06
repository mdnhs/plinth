import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
// The lightbox is the shared one drawn once (`2062:13849`, an Experience frame): its Figma values live there.
import {
  lightboxFigma,
  lightboxOffsets,
} from "../../src/features/experience/components/public/experience-public.figma";
import { e2eDbLock } from "../support/db-lock";
import {
  openFixture,
  serveE2eMedia,
  setPageTheme,
  type PublicFixture,
} from "../support/experience-public";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import {
  clearPublicProjects,
  figmaProjects,
  PROJECTS_HOME_INTRO,
  seedPublicProjects,
} from "../support/projects-public";
import { prodOrigin } from "../support/servers";
import { e2eTestDatabaseUrl } from "../support/test-db";
import type { E2eTheme } from "../support/theme";

test.describe.configure({ mode: "serial" });

const testUrl = e2eTestDatabaseUrl();
const dbLock = e2eDbLock(testUrl);
let fx: PublicFixture | undefined;
let notReady: string | undefined;

const isDesktop = (info: TestInfo) => info.project.name === "desktop-1440";
const isMobile = (info: TestInfo) => info.project.name === "mobile-390";
const slot = (page: Page, name: string) => page.locator(`[data-slot="${name}"]`);
const light: E2eTheme = { mode: "light", accent: "green" };
const DETAIL = `${prodOrigin}/projects/skyvoya`;

test.beforeAll(() => dbLock.acquire());
test.beforeAll(async ({ playwright }, info) => {
  if (!isDesktop(info) && !isMobile(info)) return;
  notReady = await testDbNotReadyReason(testUrl);
  if (notReady) return;
  fx = await openFixture(playwright, testUrl!);
  // 14 photos, as the lightbox frame draws (6 thumbnails and "+8").
  await seedPublicProjects(fx, figmaProjects("detail", 14), PROJECTS_HOME_INTRO);
});
test.afterAll(async () => {
  if (fx) {
    await clearPublicProjects(fx).catch(() => {});
    await fx.close();
  }
  await dbLock.release();
});
test.beforeEach(async ({ page }, info) => {
  test.skip(!isDesktop(info) && !isMobile(info), "1440 and 390");
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  await serveE2eMedia(page);
});

const tiles = (page: Page, info: TestInfo) =>
  isMobile(info) ? slot(page, "detail-gallery-slide") : slot(page, "detail-gallery-tile");

test("[PRJ-067] a tile opens ?photo=N with push, the arrows browse with replace, Back closes", async ({
  page,
}, info) => {
  test.skip(!isDesktop(info), "1440");
  await page.goto(DETAIL);
  const before = await page.evaluate(() => history.length);
  await tiles(page, info).nth(1).click();
  const dialog = page.getByRole("dialog", { name: "Skyvoya gallery" });
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL(/\?photo=2$/);
  await expect(slot(page, "lightbox-counter")).toHaveText("2 / 14");
  await expect(slot(page, "lightbox-caption")).toHaveText("Seat selection");
  await expect(slot(page, "lightbox-meta")).toHaveText("2025  ·  Skyvoya");
  expect(await page.evaluate(() => history.length)).toBe(before + 1);
  await slot(page, "lightbox-next").click();
  await expect(page).toHaveURL(/\?photo=3$/);
  expect(await page.evaluate(() => history.length)).toBe(before + 1);
  await page.goBack();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(DETAIL);
});

test("[PRJ-067] a direct ?photo=3 opens photo 3; out-of-range and non-numeric values are ignored", async ({
  page,
}, info) => {
  test.skip(!isDesktop(info), "1440");
  await page.goto(`${DETAIL}?photo=3`);
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(slot(page, "lightbox-counter")).toHaveText("3 / 14");
  for (const value of ["15", "0", "abc", "2.5"]) {
    await page.goto(`${DETAIL}?photo=${value}`);
    await expect(slot(page, "detail-gallery")).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
});

test("[PRJ-067] the open lightbox on a project matches Figma 2062:13849 (strict layer and pixels)", async ({
  page,
}, info) => {
  test.skip(!isDesktop(info), "1440");
  await page.goto(`${DETAIL}?photo=2`);
  await page.evaluate(() => document.fonts.ready);
  await expect(slot(page, "lightbox-close")).toBeFocused();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  const f = lightboxFigma;
  await expectMatchesFigma(slot(page, "lightbox"), f.root, light);
  await expectMatchesFigma(slot(page, "lightbox-counter"), f.counter, light);
  await expectMatchesFigma(slot(page, "lightbox-close"), f.close, light);
  await expectMatchesFigma(slot(page, "lightbox-photo"), f.photo, light);
  await expectMatchesFigma(slot(page, "lightbox-prev"), f.arrow, light);
  await expectMatchesFigma(slot(page, "lightbox-next"), f.arrow, light);
  await expectMatchesFigma(slot(page, "lightbox-caption"), f.caption, light);
  await expectMatchesFigma(slot(page, "lightbox-meta"), f.meta, light);
  await expectMatchesFigma(slot(page, "lightbox-hint"), f.hint, light);
  const thumbs = slot(page, "lightbox-thumb").filter({ visible: true });
  await expect(thumbs).toHaveCount(6);
  await expectMatchesFigma(thumbs.nth(0), f.thumb, light);
  await expectMatchesFigma(thumbs.nth(1), f.thumbCurrent, light);
  await expect(slot(page, "lightbox-thumb-more")).toHaveText("+8");
  for (const [name, o] of Object.entries(lightboxOffsets)) {
    const box =
      name === "thumbs"
        ? (await slot(page, "lightbox-thumb").first().boundingBox())!
        : (await slot(page, `lightbox-${name}`).boundingBox())!;
    expect(Math.abs(box.x - o.x), `${name} x`).toBeLessThanOrEqual(0.5);
    expect(Math.abs(box.y - o.y), `${name} y`).toBeLessThanOrEqual(0.5);
  }
  // The frame's line is "Aug 2026  ·  Kestrel Labs" (an Experience frame), longer than "2025  ·  Skyvoya": the
  // line is masked at the frame's length (its text and position are checked above).
  await slot(page, "lightbox-meta").evaluate((el) => {
    (el as HTMLElement).style.display = "inline-block";
    (el as HTMLElement).style.minWidth = "160px";
  });
  // Icons: Figma draws them in `background` on the white circles (invisible, OD-131), so the circles are masked.
  await expectScreenshotMatchesFigma(slot(page, "lightbox"), "projects-lightbox", {
    maskImages: true,
    maskElements: [
      slot(page, "lightbox-meta"),
      slot(page, "lightbox-close"),
      slot(page, "lightbox-prev"),
      slot(page, "lightbox-next"),
      slot(page, "lightbox-thumb-more"),
    ],
  });
});

test("[PRJ-067] arrows stop at the ends (aria-disabled), Esc closes and focus returns to the tile", async ({
  page,
}, info) => {
  test.skip(!isDesktop(info), "1440");
  await page.goto(DETAIL);
  const tile = tiles(page, info).first();
  await tile.click();
  await expect(slot(page, "lightbox-counter")).toHaveText("1 / 14");
  await expect(slot(page, "lightbox-prev")).toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("ArrowLeft");
  await expect(slot(page, "lightbox-counter")).toHaveText("1 / 14");
  await page.keyboard.press("ArrowRight");
  await expect(slot(page, "lightbox-counter")).toHaveText("2 / 14");
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    expect(
      await page.evaluate(() => Boolean(document.activeElement?.closest('[data-slot="lightbox"]'))),
    ).toBe(true);
  }
  expect(await page.locator("main").evaluate((el) => el.closest("[inert]") !== null)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(tile).toBeFocused();
  await expect(page).toHaveURL(DETAIL);
  expect(await page.locator("main").evaluate((el) => el.closest("[inert]") !== null)).toBe(false);
});

test("[PRJ-067] the last photo disables Next and keeps focus in the dialog", async ({
  page,
}, info) => {
  test.skip(!isDesktop(info), "1440");
  await page.goto(`${DETAIL}?photo=13`);
  const next = slot(page, "lightbox-next");
  await next.focus();
  await page.keyboard.press("Enter");
  await expect(slot(page, "lightbox-counter")).toHaveText("14 / 14");
  await expect(next).toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("Enter");
  await expect(slot(page, "lightbox-counter")).toHaveText("14 / 14");
  await expect(next).toBeFocused();
});

test("[PRJ-086] the open lightbox is a labelled dialog and passes axe in Light and Dark", async ({
  page,
}, info) => {
  await page.goto(DETAIL);
  await tiles(page, info).nth(1).click();
  await expect(page.getByRole("dialog", { name: "Skyvoya gallery" })).toBeVisible();
  for (const mode of ["light", "dark"] as const) {
    await setPageTheme(page, mode, "green");
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(violations, `axe ${mode}`).toEqual([]);
  }
});
