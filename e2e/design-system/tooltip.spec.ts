import { expect, test, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import { tooltipArrow, tooltipFigma } from "../../src/shared/ui/tooltip/tooltip.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const dark: E2eTheme = { mode: "dark", accent: "green" };
const themes: E2eTheme[] = [light, dark, { mode: "light", accent: "violet" }];

const frame = (page: Page) => page.locator('[data-figma="tooltip"]');
const bubble = (page: Page) => frame(page).locator('[data-slot="tooltip-content"]');
const arrow = (page: Page) => frame(page).locator('[data-slot="tooltip-arrow"]');
const trigger = (page: Page) => page.getByRole("button", { name: "Copy email" });
const live = (page: Page) => page.locator("body > [data-radix-popper-content-wrapper]");
const liveBubble = (page: Page) => live(page).locator('[data-slot="tooltip-content"]');

for (const theme of themes) {
  test(`[DSN-085] tooltip matches Figma in ${theme.mode}/${theme.accent}`, async ({ page }) => {
    await page.goto("/dev/components#tooltip");
    await expectMatchesFigma(bubble(page), tooltipFigma.bubble, theme);
    // The arrow is filled with the bubble colour (`primary` for the theme).
    const [fill, bg] = await Promise.all([
      arrow(page).evaluate((el) => getComputedStyle(el).fill),
      bubble(page).evaluate((el) => getComputedStyle(el).backgroundColor),
    ]);
    expect(fill).toBe(bg);
  });
}

test("[DSN-084] the tooltip matches the Figma baseline outside its text", async ({ page }) => {
  await page.goto("/dev/components#tooltip");
  await applyTheme(page, light);
  await expectScreenshotMatchesFigma(frame(page), "tooltip");
});

test("[DSN-084] the arrow is the Figma triangle, centred below the bubble", async ({ page }) => {
  await page.goto("/dev/components#tooltip");
  const o = (await bubble(page).boundingBox())!;
  const a = (await arrow(page).boundingBox())!;
  expect([a.x - o.x, a.y - o.y, a.width, a.height]).toEqual([...tooltipArrow.box]);
  expect(await arrow(page).locator("path").getAttribute("d")).toBe(tooltipArrow.path);
});

/**
 * Keyboard focus opens the tooltip at once. Radix closes a tooltip when the page scrolls, and the scroll
 * to #tooltip after a (re)load can land after the focus, so focus again until it stays open.
 */
async function focusOpen(page: Page) {
  await expect(async () => {
    await trigger(page).blur();
    await trigger(page).focus();
    await expect(liveBubble(page)).toBeVisible({ timeout: 1000 });
  }).toPass();
}

test.describe("tooltip behaviour", () => {
  test("[DSN-086] keyboard focus opens it at once and describes the trigger; Escape closes it", async ({
    page,
  }) => {
    await page.goto("/dev/components#tooltip");
    await focusOpen(page);
    await expect(trigger(page)).toHaveAttribute("aria-describedby", /.+/);
    await expect(trigger(page)).toHaveAccessibleDescription("Copy email");
    await page.keyboard.press("Escape");
    await expect(live(page)).toHaveCount(0);
    await expect(trigger(page)).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Next control" })).toBeFocused();
    await expect(live(page)).toHaveCount(0);
  });

  test("[DSN-086] hover opens it after the delay, sits above the trigger, and stays while the pointer is on it", async ({
    page,
  }) => {
    await page.goto("/dev/components#tooltip");
    await trigger(page).hover();
    await expect(liveBubble(page)).toBeVisible();
    // Centred above the trigger, arrow tip 4px above it (sideOffset 4).
    const t = (await trigger(page).boundingBox())!;
    const b = (await liveBubble(page).boundingBox())!;
    expect(Math.round(b.x + b.width / 2)).toBe(Math.round(t.x + t.width / 2));
    expect(Math.round(t.y - (b.y + b.height))).toBe(4 + 5);
    // Hoverable: moving the pointer onto the bubble keeps it open (WCAG 1.4.13).
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 5 });
    await page.waitForTimeout(300);
    await expect(liveBubble(page)).toBeVisible();
    // Leaving both closes it.
    await page.mouse.move(5, 5, { steps: 5 });
    await expect(live(page)).toHaveCount(0);
  });

  test("[DSN-085] the portalled tooltip takes the Dark theme", async ({ page }) => {
    await page.goto("/dev/components#tooltip");
    await applyTheme(page, dark);
    await focusOpen(page);
    await expectMatchesFigma(liveBubble(page), { ...tooltipFigma.bubble, width: undefined }, dark);
  });
});
