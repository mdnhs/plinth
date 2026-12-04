import { expect, test, type Page } from "../support/gallery-test";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { expectMatchesFigma } from "../support/figma-expect";
import { applyTheme, type E2eTheme } from "../support/theme";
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


const barIn = (page: Page, figma: string, slot: string) =>
  page.locator(`[data-figma="${figma}"] [data-slot="${slot}"]`);

// Figma draws the bars under device chrome (39px status bar, home indicator): the baselines are the web parts
// only, cut out with the manifest `crop` (app bar Row + its bottom stroke, tab bar Tabs + top stroke, the action
// bar symbol without its Shadow/top bleed). Icon budgets: measured in docs/testing.md.
const visual = [
  { name: "admin-mobile-app-bar-root", figma: "admin-mobile-app-bar-root", slot: "mobile-app-bar", icons: 4 },
  { name: "admin-mobile-app-bar-detail", figma: "admin-mobile-app-bar-detail", slot: "mobile-app-bar", icons: 4 },
  // Four 22px icons on Figma's half-pixel tab grid (tabs 93.5 wide, pills at x 17.75): 119 measured, 8 + 4 x 28 = 120.
  { name: "admin-mobile-tab-bar", figma: "admin-mobile-tab-bar", slot: "mobile-tab-bar", icons: 28 },
  { name: "admin-mobile-action-bar-dirty", figma: "admin-mobile-action-bar-dirty", slot: "mobile-action-bar", icons: 4 },
] as const;

for (const v of visual) {
  test(`[ADM-015] [ADM-023] ${v.name} matches the Figma pixels outside text`, async ({ page }) => {
    await page.goto("/dev/components#admin-mobile-bars");
    await applyTheme(page, themes[0]!);
    const bar = barIn(page, v.figma, v.slot);
    await expectScreenshotMatchesFigma(bar, v.name, {
      iconBudget: v.icons,
      // The root bar's 32px avatar is Figma's sample photo (the picture itself is covered by the Avatar spec).
      ...(v.name === "admin-mobile-app-bar-root" ? { maskImages: true } : {}),
    });
  });
}
