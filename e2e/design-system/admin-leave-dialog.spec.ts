import { expect, test, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import { dialogFigma } from "../../src/shared/ui/dialog/dialog.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const themes: E2eTheme[] = [
  light,
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];

const frame = (page: Page) => page.locator('[data-figma="admin-leave-dialog"]');
const dialog = (page: Page) => frame(page).locator('[data-slot="dialog-content"]');

for (const theme of themes) {
  test(`[ADM-037] LeaveDialog matches Figma in ${theme.mode}/${theme.accent}`, async ({ page }) => {
    await page.goto("/dev/components#admin-leave-dialog");
    await expectMatchesFigma(dialog(page), dialogFigma.content, theme);
  });
}

test("[ADM-037] LeaveDialog matches Figma baseline outside text", async ({ page }) => {
  await page.goto("/dev/components#admin-leave-dialog");
  await applyTheme(page, light);
  await expectScreenshotMatchesFigma(frame(page), "admin-leave-dialog", {
    maskOutside: dialog(page),
    // Default budget (8 + 4 for the 20px alert icon): measured within 8 (docs/testing.md).
  });
  await expect(dialog(page).getByRole("button", { name: "Keep editing" })).toBeVisible();
  await expect(dialog(page).getByRole("button", { name: "Discard changes" })).toBeVisible();
});
