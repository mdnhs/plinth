import { expect, test, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import { sheetFigma, sheetRightLayout } from "../../src/shared/ui/sheet/sheet.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const dark: E2eTheme = { mode: "dark", accent: "green" };
const themes: E2eTheme[] = [light, dark, { mode: "light", accent: "violet" }];

const frame = (page: Page) => page.locator('[data-figma="sheet-right"]');
const content = (page: Page) => frame(page).locator('[data-slot="sheet-content"]');
const openButton = (page: Page, name: string) =>
  page.locator('[data-figma="sheet-live"] button', { hasText: name });
const modal = (page: Page) => page.locator('body > [data-slot="sheet-content"]');
const overlay = (page: Page) => page.locator('body > [data-slot="sheet-overlay"]');

for (const theme of themes) {
  test(`[DSN-088] the right sheet container matches Figma in ${theme.mode}/${theme.accent}`, async ({
    page,
  }) => {
    await page.goto("/dev/components#sheet");
    await expectMatchesFigma(content(page), { ...sheetFigma.right, height: 844 }, theme);
  });
}

test("[DSN-087] the right sheet sits at the Figma position in the 390x844 screen", async ({
  page,
}) => {
  await page.goto("/dev/components#sheet");
  const f = (await frame(page).boundingBox())!;
  const c = (await content(page).boundingBox())!;
  expect([f.width, f.height]).toEqual([...sheetRightLayout.screen]);
  expect([c.x - f.x, c.y - f.y, c.width, c.height]).toEqual([...sheetRightLayout.sheet]);
});

test("[DSN-087] the right sheet container matches the Figma baseline (scrim and Task 14 content masked)", async ({
  page,
}) => {
  await page.goto("/dev/components#sheet");
  await applyTheme(page, light);
  // The scrim (Figma: unbound #000 at 45% over the page; code: `overlay` at 45%, asserted strictly) and the
  // Shadow/sheet bleed on it lie outside the sheet; the header, nav and footer are Task 14's content.
  await expectScreenshotMatchesFigma(frame(page), "sheet-right", {
    maskOutside: content(page),
    maskElements: [0, 1, 2].map((i) =>
      content(page).locator('[data-slot="sheet-placeholder"]').nth(i),
    ),
  });
});

test.describe("modal right sheet (390x844 screen)", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("[DSN-089] opens docked right, 312 wide, full height, over the overlay scrim at 45%", async ({
    page,
  }) => {
    await page.goto("/dev/components#sheet");
    await applyTheme(page, light);
    await openButton(page, "Open menu sheet").click();
    await expect(page.getByRole("dialog", { name: "Menu" })).toBeVisible();
    await expectMatchesFigma(modal(page), { ...sheetFigma.right, height: 844 }, light);
    const b = (await modal(page).boundingBox())!;
    expect([b.x, b.y, b.width, b.height]).toEqual([...sheetRightLayout.sheet]);
    await expectMatchesFigma(overlay(page), sheetFigma.overlay, light);
    const o = (await overlay(page).boundingBox())!;
    expect([o.x, o.y, o.width, o.height]).toEqual([0, 0, 390, 844]);
  });

  test("[DSN-089] focus is trapped; Escape closes and returns focus to the trigger", async ({
    page,
  }) => {
    await page.goto("/dev/components#sheet");
    await openButton(page, "Open menu sheet").focus();
    await page.keyboard.press("Enter");
    await expect(modal(page)).toBeVisible();
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press("Tab");
      expect(await modal(page).evaluate((m) => m.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(modal(page)).toHaveCount(0);
    await expect(openButton(page, "Open menu sheet")).toBeFocused();
  });

  test("[DSN-089] the scrim closes it; page scroll is locked while open", async ({ page }) => {
    await page.goto("/dev/components#sheet");
    await openButton(page, "Open menu sheet").click();
    await expect(modal(page)).toBeVisible();
    const before = await page.evaluate(() => window.scrollY);
    await page.mouse.move(20, 400);
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => window.scrollY)).toBe(before);
    expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).toBe("hidden");
    await page.mouse.click(20, 400);
    await expect(modal(page)).toHaveCount(0);
    await expect(openButton(page, "Open menu sheet")).toBeFocused();
  });

  test("[DSN-089] the bottom side docks to the bottom edge, full width", async ({ page }) => {
    await page.goto("/dev/components#sheet");
    await openButton(page, "Open bottom sheet").click();
    await expect(modal(page)).toHaveAttribute("data-side", "bottom");
    const b = (await modal(page).boundingBox())!;
    expect([b.x, b.y + b.height, b.width]).toEqual([0, 844, 390]);
    await page.keyboard.press("Escape");
    await expect(openButton(page, "Open bottom sheet")).toBeFocused();
  });

  test("[DSN-088] the portalled right sheet takes the Dark theme", async ({ page }) => {
    await page.goto("/dev/components#sheet");
    await applyTheme(page, dark);
    await openButton(page, "Open menu sheet").click();
    await expectMatchesFigma(modal(page), { ...sheetFigma.right, height: 844 }, dark);
  });
});
