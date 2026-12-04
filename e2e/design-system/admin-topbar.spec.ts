import { expect, test, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";

const TOPBAR_ICON_BUDGET = 4;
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

test("[ADM-014] AdminTopbar matches the Figma pixels outside text (89:1060, exported at 1184)", async ({
  page,
}) => {
  await page.goto("/dev/components#admin-topbar");
  await applyTheme(page, themes[0]!);
  await expectScreenshotMatchesFigma(bar(page), "admin-topbar", {
    // Figma draws the search field and View site at y = 13.5 (both edges split over two pixel rows); Chrome snaps
    // them to whole pixels. Their boxes are masked here and pinned by the strict layer (size, padding, radius,
    // 1px `input` border, fill, icon size and colour) instead.
    maskElements: [bar(page).locator('[role="search"]'), bar(page).locator('[data-slot="button"]')],
    iconBudget: TOPBAR_ICON_BUDGET,
  });
});

test("[ADM-014] AdminTopbar displays breadcrumb, no ⌘K chip (Figma instance has showShortcut off) and View site link", async ({
  page,
}) => {
  await page.goto("/dev/components#admin-topbar");
  await expect(bar(page).getByText("Content")).toBeVisible();
  await expect(bar(page).getByText("Experience")).toBeVisible();
  await expect(bar(page).getByText("⌘K")).toHaveCount(0);
  const link = bar(page).getByRole("link", { name: /View site/i });
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", /noopener/);
});

