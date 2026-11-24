import { expect, test, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import { dividerHatchFigma } from "../../src/shared/ui/divider-hatch/divider-hatch.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const themes: E2eTheme[] = [
  { mode: "light", accent: "green" },
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];
const frame = (page: Page) => page.locator('[data-figma="divider-hatch"]');

test.beforeEach(async ({ page }) => {
  await page.goto("/dev/components#divider-hatch");
});

test("[DSN-021] matches the Figma baseline (tint and 8px diagonal lines)", async ({ page }) => {
  await applyTheme(page, light);
  await expectScreenshotMatchesFigma(frame(page), "divider-hatch");
});

for (const theme of themes) {
  test(`[DSN-022] matches Figma in ${theme.mode}/${theme.accent}`, async ({ page }) => {
    await expectMatchesFigma(frame(page).locator("> div"), dividerHatchFigma.root, theme);
    for (const edge of ["top", "bottom"])
      await expectMatchesFigma(
        frame(page).locator(`[data-rule="${edge}"]`),
        dividerHatchFigma.rule,
        theme,
      );
    // Line colour: the pattern path uses the border-strong token, whatever the theme.
    const stroke = await frame(page)
      .locator("pattern path")
      .evaluate((el) => getComputedStyle(el).stroke);
    const probe = await page.evaluate(() => {
      const el = document.createElement("i");
      el.style.color = "var(--border-strong)";
      document.body.append(el);
      const c = getComputedStyle(el).color;
      el.remove();
      return c;
    });
    expect(stroke).toBe(probe);
  });
}

test("[DSN-023] is hidden from assistive tech and takes no focus", async ({ page }) => {
  await expect(frame(page).locator("> div")).toHaveAttribute("aria-hidden", "true");
  expect(await frame(page).locator("a, button, input, [tabindex]").count()).toBe(0);
});
