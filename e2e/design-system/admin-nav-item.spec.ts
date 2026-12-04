import { expect, test, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import { adminNavItemFigma } from "../../src/shared/ui/admin/nav-item/admin-nav-item.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const themes: E2eTheme[] = [
  light,
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];

const frame = (page: Page, v: string) => page.locator(`[data-figma="admin-nav-item-${v}"]`);
const item = (page: Page, v: string) => frame(page, v).locator('[data-slot="admin-nav-item"]');

for (const variant of ["default", "hover", "active"] as const) {
  for (const theme of themes) {
    test(`[ADM-013] AdminNavItem ${variant} matches Figma in ${theme.mode}/${theme.accent}`, async ({
      page,
    }) => {
      await page.goto("/dev/components#admin-nav-item");
      await applyTheme(page, theme);
      if (variant === "hover") await item(page, variant).hover();
      await expectMatchesFigma(item(page, variant), adminNavItemFigma[variant], theme);
    });
  }

  test(`[ADM-013] AdminNavItem ${variant} matches Figma baseline outside text`, async ({ page }) => {
    await page.goto("/dev/components#admin-nav-item");
    await applyTheme(page, light);
    if (variant === "hover") await item(page, variant).hover();
    await expectScreenshotMatchesFigma(frame(page, variant), `admin-nav-item-${variant}`, {
      // 18px dashboard-square-01 AA diff against white/brand-subtle
      iconBudget: variant === "active" ? 42 : 25,
    });
  });
}

test("[ADM-013] active item has aria-current=page and 3x18 left bar; unread badge matches token", async ({
  page,
}) => {
  await page.goto("/dev/components#admin-nav-item");
  await applyTheme(page, light);
  const active = item(page, "active");
  await expect(active).toHaveAttribute("aria-current", "page");
  const bar = active.locator('[data-slot="nav-active-bar"]');
  const box = (await bar.boundingBox())!;
  expect([box.width, box.height]).toEqual([3, 18]);

  const unread = frame(page, "extras").locator('[data-slot="nav-unread"]');
  await expectMatchesFigma(unread, adminNavItemFigma.unread, light);
});

