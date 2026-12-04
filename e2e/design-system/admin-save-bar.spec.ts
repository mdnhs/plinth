import { expect, test, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import { adminSaveBarFigma } from "../../src/shared/ui/admin/save-bar/admin-save-bar.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const themes: E2eTheme[] = [
  light,
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];

const frame = (page: Page, state: string) => page.locator(`[data-figma="admin-save-bar-${state}"]`);
const bar = (page: Page, state: string) => frame(page, state).locator('[data-slot="admin-save-bar"]');

for (const state of ["dirty", "saving", "saved"] as const) {
  for (const theme of themes) {
    test(`[ADM-035] AdminSaveBar ${state} matches Figma in ${theme.mode}/${theme.accent}`, async ({
      page,
    }) => {
      await page.goto("/dev/components#admin-save-bar");
      await expectMatchesFigma(bar(page, state), adminSaveBarFigma[state], theme);
    });
  }

  test(`[ADM-035] AdminSaveBar ${state} matches Figma baseline outside text`, async ({ page }) => {
    await page.goto("/dev/components#admin-save-bar");
    await applyTheme(page, light);
    await expectScreenshotMatchesFigma(frame(page, state), `admin-save-bar-${state}`, {
      maskOutside: bar(page, state),
      ...(state === "saving" ? { iconBudget: 30 } : {}),
    });
  });
}

test("[ADM-035] AdminSaveBar button disabled states follow Dirty, Saving, Saved", async ({
  page,
}) => {
  await page.goto("/dev/components#admin-save-bar");
  await expect(bar(page, "dirty").getByRole("button", { name: "Discard" })).toBeEnabled();
  await expect(bar(page, "dirty").getByRole("button", { name: "Save draft" })).toBeEnabled();
  await expect(bar(page, "dirty").getByRole("button", { name: "Publish" })).toBeEnabled();

  await expect(bar(page, "saving").getByRole("button", { name: "Discard" })).toBeDisabled();
  await expect(bar(page, "saving").getByRole("button", { name: "Save draft" })).toBeDisabled();
  await expect(bar(page, "saving").getByRole("button", { name: "Publishing…" })).toBeDisabled();

  await expect(bar(page, "saved").getByRole("button", { name: "Discard" })).toBeDisabled();
  await expect(bar(page, "saved").getByRole("button", { name: "Save draft" })).toBeDisabled();
  await expect(bar(page, "saved").getByRole("button", { name: "Publish" })).toBeEnabled();
});

