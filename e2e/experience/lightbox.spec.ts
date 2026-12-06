import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import {
  lightboxFigma,
  lightboxOffsets,
} from "../../src/features/experience/components/public/experience-public.figma";
import { e2eDbLock } from "../support/db-lock";
import {
  clearPublicExperience,
  figmaRoles,
  HOME_INTRO,
  openFixture,
  seedPublicExperience,
  serveE2eMedia,
  setPageTheme,
  type PublicFixture,
} from "../support/experience-public";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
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
const DETAIL = `${prodOrigin}/experience/kestrel-labs`;

test.beforeAll(() => dbLock.acquire());
test.beforeAll(async ({ playwright }, info) => {
  if (!isDesktop(info) && !isMobile(info)) return;
  notReady = await testDbNotReadyReason(testUrl);
  if (notReady) return;
  fx = await openFixture(playwright, testUrl!);
  await seedPublicExperience(fx, figmaRoles("detail"), HOME_INTRO);
});
test.afterAll(async () => {
  if (fx) {
    await clearPublicExperience(fx).catch(() => {});
    await fx.close();
  }
  await dbLock.release();
});
test.beforeEach(async ({ page }, info) => {
  test.skip(!isDesktop(info) && !isMobile(info), "1440 and 390");
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  await serveE2eMedia(page);
});

async function openTile(page: Page, info: TestInfo, index: number) {
  await page.goto(DETAIL);
  const tiles = isMobile(info)
    ? slot(page, "detail-gallery-slide")
    : slot(page, "detail-gallery-tile");
  const tile = tiles.nth(index);
  await tile.click();
  return tile;
}

test("[EXP-066] a tile opens ?photo=N, arrows browse with replace, Back closes", async ({
  page,
}, info) => {
  test.skip(!isDesktop(info), "1440");
  await page.goto(DETAIL);
  const before = await page.evaluate(() => history.length);
  await slot(page, "detail-gallery-tile").nth(1).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL(/\?photo=2$/);
  await expect(slot(page, "lightbox-counter")).toHaveText("2 / 14");
  expect(await page.evaluate(() => history.length)).toBe(before + 1);
  await slot(page, "lightbox-next").click();
  await expect(page).toHaveURL(/\?photo=3$/);
  expect(await page.evaluate(() => history.length)).toBe(before + 1);
  await page.goBack();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(DETAIL);
});

test("[EXP-066] a direct ?photo=3 opens photo 3; out-of-range and non-numeric values are ignored", async ({
  page,
}, info) => {
  test.skip(!isDesktop(info), "1440");
  await page.goto(`${DETAIL}?photo=3`);
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(slot(page, "lightbox-counter")).toHaveText("3 / 14");
  await expect(slot(page, "lightbox-caption")).toHaveText("Pair programming");
  for (const value of ["15", "0", "abc", "2.5"]) {
    await page.goto(`${DETAIL}?photo=${value}`);
    await expect(slot(page, "detail-gallery")).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
});

test("[EXP-066] VIEW ALL opens the lightbox at photo 7", async ({ page }, info) => {
  test.skip(!isDesktop(info), "1440");
  await page.goto(DETAIL);
  await slot(page, "detail-gallery-more").click();
  await expect(page).toHaveURL(/\?photo=7$/);
  await expect(slot(page, "lightbox-counter")).toHaveText("7 / 14");
});

test("[EXP-066] the open lightbox matches Figma 2062:13849 (strict layer and pixels)", async ({
  page,
}, info) => {
  test.skip(!isDesktop(info), "1440");
  await page.goto(`${DETAIL}?photo=2`);
  await page.evaluate(() => document.fonts.ready);
  // The dialog focuses its close button on open (focus ring); Figma draws the resting state.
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
  await expectMatchesFigma(slot(page, "lightbox-thumb-more"), f.thumb, light);
  await expect(slot(page, "lightbox-thumb-more")).toHaveText("+8");
  await expect(slot(page, "lightbox-meta")).toHaveText("Aug 2026  ·  Kestrel Labs");
  const at = async (name: string) => (await slot(page, name).boundingBox())!;
  for (const [name, o] of Object.entries(lightboxOffsets)) {
    const box =
      name === "thumbs"
        ? (await slot(page, "lightbox-thumb").first().boundingBox())!
        : await at(`lightbox-${name}`);
    expect(Math.abs(box.x - o.x), `${name} x`).toBeLessThanOrEqual(0.5);
    expect(Math.abs(box.y - o.y), `${name} y`).toBeLessThanOrEqual(0.5);
  }
  // Icons: Figma draws them in `background` on the white circles (invisible, OD-131), so the circles are masked.
  await expectScreenshotMatchesFigma(slot(page, "lightbox"), "experience-lightbox", {
    maskImages: true,
    maskElements: [
      slot(page, "lightbox-close"),
      slot(page, "lightbox-prev"),
      slot(page, "lightbox-next"),
      slot(page, "lightbox-thumb-more"),
    ],
  });
});

test("[EXP-067] arrow keys browse without wrapping, Esc closes and focus returns to the tile", async ({
  page,
}, info) => {
  test.skip(!isDesktop(info), "1440");
  const tile = await openTile(page, info, 0);
  await expect(slot(page, "lightbox-counter")).toHaveText("1 / 14");
  await expect(slot(page, "lightbox-prev")).toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("ArrowLeft");
  await expect(slot(page, "lightbox-counter")).toHaveText("1 / 14");
  await page.keyboard.press("ArrowRight");
  await expect(slot(page, "lightbox-counter")).toHaveText("2 / 14");
  await expect(slot(page, "lightbox-thumb").nth(1)).toHaveAttribute("aria-current", "true");
  // Focus stays inside the dialog.
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    expect(
      await page.evaluate(() => Boolean(document.activeElement?.closest('[data-slot="lightbox"]'))),
    ).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(tile).toBeFocused();
  await expect(page).toHaveURL(DETAIL);
});

test("[EXP-067] Next pressed up to the last photo keeps focus in the dialog; the page behind is inert", async ({
  page,
}, info) => {
  test.skip(!isDesktop(info), "1440");
  await page.goto(`${DETAIL}?photo=13`);
  await expect(slot(page, "lightbox-counter")).toHaveText("13 / 14");
  const next = slot(page, "lightbox-next");
  await next.focus();
  await page.keyboard.press("Enter");
  await expect(slot(page, "lightbox-counter")).toHaveText("14 / 14");
  await expect(next).toHaveAttribute("aria-disabled", "true");
  // Enter on the disabled end does nothing, and focus has not fallen out of the dialog.
  await page.keyboard.press("Enter");
  await expect(slot(page, "lightbox-counter")).toHaveText("14 / 14");
  await expect(next).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(slot(page, "lightbox-counter")).toHaveText("13 / 14");
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press("Tab");
    expect(
      await page.evaluate(() => Boolean(document.activeElement?.closest('[data-slot="lightbox"]'))),
    ).toBe(true);
  }
  expect(await page.locator("main").evaluate((el) => el.closest("[inert]") !== null)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await page.locator("main").evaluate((el) => el.closest("[inert]") !== null)).toBe(false);
});

test("[EXP-067] at 390 the lightbox is full screen, swipes to browse and has no keyboard hint", async ({
  page,
}, info) => {
  test.skip(!isMobile(info), "390");
  await openTile(page, info, 0);
  await expect(slot(page, "lightbox-hint")).toBeHidden();
  await expect(slot(page, "lightbox-prev")).toBeHidden();
  const box = (await slot(page, "lightbox-photo").boundingBox())!;
  expect(Math.round(box.width)).toBe(390);
  const y = box.y + box.height / 2;
  await page.mouse.move(300, y);
  await page.mouse.down();
  await page.mouse.move(100, y, { steps: 5 });
  await page.mouse.up();
  await expect(slot(page, "lightbox-counter")).toHaveText("2 / 14");
  await expect(page).toHaveURL(/\?photo=2$/);
});

test("[EXP-086] the open lightbox passes axe in Light and Dark and reduced motion drops its transition", async ({
  page,
}, info) => {
  await openTile(page, info, 1);
  await expect(page.getByRole("dialog", { name: "Software Engineer gallery" })).toBeVisible();
  for (const mode of ["light", "dark"] as const) {
    await setPageTheme(page, mode, "green");
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(violations, `axe ${mode}`).toEqual([]);
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await slot(page, "lightbox").evaluate((el) => getComputedStyle(el).animationName)).toBe(
    "none",
  );
  expect(
    await slot(page, "detail-gallery-carousel").evaluate(
      (el) => getComputedStyle(el).scrollBehavior,
    ),
  ).toBe("auto");
});
