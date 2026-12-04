import { expect, test, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import { adminSidebarFigma } from "../../src/shared/ui/admin/sidebar/admin-sidebar.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const themes: E2eTheme[] = [
  light,
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];

const frame = (page: Page) => page.locator('[data-figma="admin-sidebar"]');
const sidebar = (page: Page) => frame(page).locator('[data-slot="admin-sidebar"]');

for (const theme of themes) {
  test(`[ADM-011] AdminSidebar matches Figma in ${theme.mode}/${theme.accent}`, async ({
    page,
  }) => {
    await page.goto("/dev/components#admin-sidebar");
    await expectMatchesFigma(sidebar(page), adminSidebarFigma.root, theme);
    await expectMatchesFigma(
      sidebar(page).locator('[data-slot="admin-sidebar-account"]'),
      adminSidebarFigma.account,
      theme,
    );
    await expectMatchesFigma(
      sidebar(page).locator('[data-slot="admin-site-status"]'),
      adminSidebarFigma.siteStatus,
      theme,
    );
    await expectMatchesFigma(
      sidebar(page).locator('[data-slot="admin-sidebar-footer"]'),
      adminSidebarFigma.footer,
      theme,
    );
  });
}

test("[ADM-011] AdminSidebar matches Figma baseline outside text", async ({ page }) => {
  await page.goto("/dev/components#admin-sidebar");
  await applyTheme(page, light);
  await expectScreenshotMatchesFigma(frame(page), "admin-sidebar", {
    maskImages: true,
    // 13 SVG icons across nav items, site status (open arrow) and sign out: measured 264 outside the arcs,
    // 8 + 13 x 20 = 268. With the old globe-02 SEO icon it is 379 (fails), docs/testing.md.
    iconBudget: 20,
  });
  await expect(sidebar(page).getByRole("navigation", { name: "Admin" })).toBeVisible();
});

