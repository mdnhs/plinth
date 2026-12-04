import { expect, test, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { type E2eTheme } from "../support/theme";
import { adminTopbarFigma } from "../../src/shared/ui/admin/topbar/admin-topbar.figma";

const themes: E2eTheme[] = [
  { mode: "light", accent: "green" },
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];

const bar = (page: Page) => page.locator('[data-figma="admin-topbar"] [data-slot="admin-topbar"]');

for (const theme of themes) {
  test(`[ADM-014] AdminTopbar matches Figma strict layer in ${theme.mode}/${theme.accent}`, async ({
    page,
  }) => {
    await page.goto("/dev/components#admin-topbar");
    await expectMatchesFigma(bar(page), adminTopbarFigma.root, theme);
    await expectMatchesFigma(bar(page).locator('[role="search"]'), adminTopbarFigma.search, theme);
    await expectMatchesFigma(
      bar(page).locator('[data-slot="button"]'),
      adminTopbarFigma.viewSite,
      theme,
    );
  });
}

test("[ADM-014] AdminTopbar displays breadcrumb, ⌘K shortcut and View site link", async ({
  page,
}) => {
  await page.goto("/dev/components#admin-topbar");
  await expect(bar(page).getByText("Content")).toBeVisible();
  await expect(bar(page).getByText("Experience")).toBeVisible();
  await expect(bar(page).getByText("⌘K")).toBeVisible();
  const link = bar(page).getByRole("link", { name: /View site/i });
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", /noopener/);
});

