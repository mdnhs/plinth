import { expect, type Locator } from "@playwright/test";

/**
 * Moves the element by less than a pixel (position: relative) so its box starts on whole pixels.
 * Gallery content above it (text with `normal` line height) leaves fractional offsets, and a box at
 * y = 543.34 is captured one row taller than its Figma baseline, which fails on size alone.
 */
export async function snapToPixelGrid(locator: Locator): Promise<void> {
  await locator.evaluate((el: HTMLElement) => {
    el.style.removeProperty("top");
    el.style.removeProperty("left");
    const r = el.getBoundingClientRect();
    if (getComputedStyle(el).position === "static") el.style.position = "relative";
    el.style.top = `${Math.round(r.top) - r.top}px`;
    el.style.left = `${Math.round(r.left) - r.left}px`;
  });
}

/**
 * Visual layer: compares the element with its Figma baseline e2e/figma-baseline/<project>/<name>.png
 * (written by `pnpm figma:baselines`) using the calibrated global tolerance.
 */
export async function expectScreenshotMatchesFigma(
  locator: Locator,
  name: string,
  options: { timeout?: number } = {},
): Promise<void> {
  await locator.page().evaluate(() => document.fonts.ready);
  await snapToPixelGrid(locator);
  await expect(locator).toHaveScreenshot(`${name}.png`, options);
}
