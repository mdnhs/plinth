import { expect, test } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { type E2eTheme } from "../support/theme";
import { mobileActionBarFigma } from "../../src/shared/ui/admin/mobile-action-bar/mobile-action-bar.figma";
import { mobileAppBarFigma } from "../../src/shared/ui/admin/mobile-app-bar/mobile-app-bar.figma";
import { mobileTabBarFigma } from "../../src/shared/ui/admin/mobile-tab-bar/mobile-tab-bar.figma";

const themes: E2eTheme[] = [
  { mode: "light", accent: "green" },
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];

for (const theme of themes) {
  test(`[ADM-015] [ADM-023] mobile admin bars match Figma strict tokens in ${theme.mode}/${theme.accent}`, async ({
    page,
  }) => {
    await page.goto("/dev/components#admin-mobile-bars");

    const rootBar = page.locator('[data-figma="admin-mobile-app-bar-root"] [data-slot="mobile-app-bar"]');
    await expectMatchesFigma(rootBar, mobileAppBarFigma.root, theme);
    await expectMatchesFigma(
      rootBar.locator('[data-slot="mobile-app-bar-title"]'),
      mobileAppBarFigma.rootTitle,
      theme,
    );

    const detailBar = page.locator('[data-figma="admin-mobile-app-bar-detail"] [data-slot="mobile-app-bar"]');
    await expectMatchesFigma(detailBar, mobileAppBarFigma.detail, theme);
    await expectMatchesFigma(
      detailBar.locator('[data-slot="mobile-app-bar-title"]'),
      mobileAppBarFigma.detailTitle,
      theme,
    );

    const tabBar = page.locator('[data-figma="admin-mobile-tab-bar"] [data-slot="mobile-tab-bar"]');
    await expectMatchesFigma(tabBar, mobileTabBarFigma.root, theme);
    await expectMatchesFigma(
      tabBar.locator('[data-slot="mobile-tab"][data-active="true"] [data-slot="mobile-tab-pill"]'),
      mobileTabBarFigma.pillActive,
      theme,
    );
    await expectMatchesFigma(
      tabBar.locator('[data-slot="mobile-tab-unread"]'),
      mobileTabBarFigma.unreadBadge,
      theme,
    );

    const dirtyAction = page.locator('[data-figma="admin-mobile-action-bar-dirty"] [data-slot="mobile-action-bar"]');
    await expectMatchesFigma(dirtyAction, mobileActionBarFigma.dirty, theme);
  });
}

test("[ADM-015] [ADM-016] mobile action buttons maintain 40px+ touch targets", async ({ page }) => {
  await page.goto("/dev/components#admin-mobile-bars");
  const backBtn = page.locator('[data-figma="admin-mobile-app-bar-detail"] [data-slot="mobile-app-bar-back"]');
  const box = (await backBtn.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(40);
  expect(box.height).toBeGreaterThanOrEqual(40);
});

