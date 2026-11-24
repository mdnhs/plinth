import { expect, test, type Page } from "@playwright/test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import {
  bottomSheetFigma,
  bottomSheetLayout,
} from "../../src/shared/ui/bottom-sheet/bottom-sheet.figma";
import { sheetFigma } from "../../src/shared/ui/sheet/sheet.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const dark: E2eTheme = { mode: "dark", accent: "green" };
const themes: E2eTheme[] = [light, dark, { mode: "light", accent: "violet" }];

const frame = (page: Page) => page.locator('[data-figma="bottom-sheet"]');
const content = (page: Page) => frame(page).locator('[data-slot="sheet-content"]');
const slot = (page: Page, name: string) => content(page).locator(`[data-slot="${name}"]`);
const rows = (page: Page) => content(page).locator('[data-slot="menu-item"]');
const trigger = (page: Page) => page.locator('[data-figma="bottom-sheet-live"] button');
const modal = (page: Page) => page.locator('body > [data-slot="sheet-content"]');

const box = async (page: Page, loc: ReturnType<Page["locator"]>) => {
  const o = (await content(page).boundingBox())!;
  const b = (await loc.boundingBox())!;
  return [b.x - o.x, b.y - o.y, b.width, b.height];
};

for (const theme of themes) {
  test(`[DSN-088] bottom sheet matches Figma in ${theme.mode}/${theme.accent}`, async ({
    page,
  }) => {
    await page.goto("/dev/components#bottom-sheet");
    await expectMatchesFigma(content(page), bottomSheetFigma.content, theme);
    await expectMatchesFigma(slot(page, "bottom-sheet-grabber"), bottomSheetFigma.grabber, theme);
    await expectMatchesFigma(slot(page, "bottom-sheet-handle"), bottomSheetFigma.handle, theme);
    await expectMatchesFigma(slot(page, "bottom-sheet-header"), bottomSheetFigma.header, theme);
    await expectMatchesFigma(slot(page, "sheet-title"), bottomSheetFigma.title, theme);
    await expectMatchesFigma(slot(page, "sheet-description"), bottomSheetFigma.subtitle, theme);
    for (const i of [0, 1, 2])
      await expectMatchesFigma(rows(page).nth(i), bottomSheetFigma.item, theme);
    await expectMatchesFigma(rows(page).nth(3), bottomSheetFigma.destructive, theme);
  });
}

test("[DSN-087] the bottom sheet matches the Figma baseline outside its text", async ({ page }) => {
  await page.goto("/dev/components#bottom-sheet");
  await applyTheme(page, light);
  await page.mouse.move(0, 0);
  // Figma's Shadow/top bleed renders darker than Chrome's identical box-shadow (Toast, Dialog, Dropdown):
  // only the sheet box is compared (its two top corner squares hold bleed too); the shadow value is checked
  // strictly (DSN-088). The four 16px icons are Figma's paths, but Figma snaps their 1.5px strokes to whole
  // pixels while Chrome anti-aliases them: 130 pixels differ (default budget 8 + 4 x 4 = 24), so
  // iconBudget 31 (8 + 4 x 31 = 132). Icon sizes are asserted in the positions test, colours by the row
  // colour (DSN-088); a hidden icon still fails (mutation proof).
  await expectScreenshotMatchesFigma(frame(page), "bottom-sheet", {
    maskOutside: content(page),
    iconBudget: 31,
  });
});

test("[DSN-087] parts sit at the Figma positions; icons are 16px", async ({ page }) => {
  await page.goto("/dev/components#bottom-sheet");
  const L = bottomSheetLayout;
  expect(await box(page, slot(page, "bottom-sheet-grabber"))).toEqual([...L.grabber]);
  expect(await box(page, slot(page, "bottom-sheet-handle"))).toEqual([...L.handle]);
  expect(await box(page, slot(page, "bottom-sheet-header"))).toEqual([...L.header]);
  // Text boxes: Figma rounds them up to whole pixels; Chrome's natural width is within 1px below.
  for (const [name, xywh] of [
    ["sheet-title", L.title],
    ["sheet-description", L.subtitle],
  ] as const) {
    const [x, y, w, h] = await box(page, slot(page, name));
    expect([x, y, h], name).toEqual([xywh[0], xywh[1], xywh[3]]);
    const natural = await slot(page, name).evaluate((el) => {
      const r = document.createRange();
      r.selectNodeContents(el);
      return r.getBoundingClientRect().width;
    });
    expect(natural, name).toBeGreaterThan(xywh[2] - 1);
    expect(natural, name).toBeLessThanOrEqual(xywh[2]);
    expect(w, name).toBe(xywh[2]);
  }
  for (const [i, xywh] of L.items.entries())
    expect(await box(page, rows(page).nth(i)), `row ${i}`).toEqual([...xywh]);
  for (const svg of await content(page).locator("svg").all()) {
    const b = (await svg.boundingBox())!;
    expect([b.width, b.height]).toEqual([16, 16]);
  }
});

test.describe("modal bottom sheet (390x844 screen)", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("[DSN-089] opens docked to the bottom, full width, over the overlay scrim at 45%", async ({
    page,
  }) => {
    await page.goto("/dev/components#bottom-sheet");
    await applyTheme(page, light);
    await trigger(page).click();
    await expect(page.getByRole("dialog", { name: "Software Engineer" })).toBeVisible();
    await expectMatchesFigma(modal(page), bottomSheetFigma.content, light);
    const b = (await modal(page).boundingBox())!;
    expect([b.x, b.y + b.height, b.width]).toEqual([0, 844, 390]);
    await expectMatchesFigma(
      page.locator('body > [data-slot="sheet-overlay"]'),
      sheetFigma.overlay,
      light,
    );
  });

  test("[DSN-089] focus moves to the first row and is trapped; Escape closes and returns focus", async ({
    page,
  }) => {
    await page.goto("/dev/components#bottom-sheet");
    await trigger(page).focus();
    await page.keyboard.press("Enter");
    const items = modal(page).getByRole("button");
    await expect(items.first()).toBeFocused();
    // Keyboard focus shows the Hover fill (the Menu Item rule).
    await expectMatchesFigma(
      items.first(),
      { ...bottomSheetFigma.item, background: "muted" },
      light,
    );
    for (const i of [1, 2, 3, 0]) {
      await page.keyboard.press("Tab");
      await expect(items.nth(i)).toBeFocused();
    }
    await page.keyboard.press("Shift+Tab");
    await expect(items.nth(3)).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(modal(page)).toHaveCount(0);
    await expect(trigger(page)).toBeFocused();
  });

  test("[DSN-089] a row or a tap on the scrim closes it and returns focus; scroll is locked meanwhile", async ({
    page,
  }) => {
    await page.goto("/dev/components#bottom-sheet");
    await trigger(page).click();
    await expect(modal(page)).toBeVisible();
    expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).toBe("hidden");
    await modal(page).getByRole("button", { name: "Duplicate" }).click();
    await expect(modal(page)).toHaveCount(0);
    await expect(trigger(page)).toBeFocused();
    await trigger(page).click();
    await page.mouse.click(195, 100);
    await expect(modal(page)).toHaveCount(0);
    await expect(trigger(page)).toBeFocused();
  });

  test("[DSN-088] the portalled sheet takes the Dark theme", async ({ page }) => {
    await page.goto("/dev/components#bottom-sheet");
    await applyTheme(page, dark);
    await trigger(page).click();
    await expectMatchesFigma(modal(page), bottomSheetFigma.content, dark);
    await expectMatchesFigma(
      modal(page).locator('[data-slot="bottom-sheet-handle"]'),
      bottomSheetFigma.handle,
      dark,
    );
  });
});
