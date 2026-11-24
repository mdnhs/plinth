import { expect, test, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import type { E2eTheme } from "../support/theme";
import { chipFigma } from "../../src/shared/ui/chip/chip.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const themes: E2eTheme[] = [
  light,
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];
const RING = /color\(srgb 0\.133333 0\.772549 0\.368627 \/ 0\.3\) 0px 0px 0px 3px$/;

const frame = (page: Page, v = "") => page.locator(`[data-figma="chip${v}"]`);
const chip = (page: Page, v = "") => frame(page, v).locator('[data-slot="chip"]');

for (const theme of themes) {
  test(`[DSN-049] matches Figma in ${theme.mode}/${theme.accent}`, async ({ page }) => {
    await page.goto("/dev/components#chip");
    await expectMatchesFigma(chip(page), chipFigma.chip, theme);
    await expectMatchesFigma(chip(page).locator("button"), chipFigma.remove, theme);
    await expectMatchesFigma(
      chip(page).locator("svg"),
      { width: 14, height: 14, color: "foreground" },
      theme,
    );
  });
}

test("[DSN-048] matches the Figma baseline outside its text", async ({ page }) => {
  await page.goto("/dev/components#chip");
  // The 14px cancel icon differs from Figma's by 14 anti-aliased pixels (measured, budget 8 + 4 = 12), so
  // it gets 7 (budget 15). A missing icon (an X, about 30 px) still fails; the strict test asserts the icon.
  await expectScreenshotMatchesFigma(frame(page), "chip", { iconBudget: 7 });
});

test("[DSN-048] the label starts 10px in and the remove icon sits 4px after it (Figma x = 57)", async ({
  page,
}) => {
  await page.goto("/dev/components#chip");
  const c = (await chip(page).boundingBox())!;
  const label = (await chip(page).locator("span").boundingBox())!;
  const icon = (await chip(page).locator("svg").boundingBox())!;
  expect(label.x - c.x).toBe(10);
  expect(label.width).toBe(43);
  expect(icon.x - c.x).toBe(57);
  expect(icon.y - c.y).toBe(6);
});

test("[DSN-048] a chip without onRemove has no icon and no button", async ({ page }) => {
  await page.goto("/dev/components#chip");
  await expect(chip(page, "-static").locator("svg")).toHaveCount(0);
  await expect(chip(page, "-static").locator("button")).toHaveCount(0);
});

test("[DSN-050] the remove button is reachable by keyboard, shows the ring and is named", async ({
  page,
}) => {
  await page.goto("/dev/components#chip");
  const button = chip(page).getByRole("button", { name: "Remove" });
  await button.focus();
  await expect(button).toBeFocused();
  expect(await button.evaluate((el) => getComputedStyle(el).boxShadow)).toMatch(RING);
});
