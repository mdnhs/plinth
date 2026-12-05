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
const card = (page: Page) => bar(page).locator('[data-slot="search-card"]');

/** Resting Search Card colours (Pin UI source tokens `--psearch-card`): the topbar search since OD-124. */
const restingCard = { light: "rgb(248, 248, 249)", dark: "rgb(22, 22, 25)" } as const;

/**
 * A transparent probe over the search column (the slot plus the card's 40px shadow reach on each side, full bar
 * height), used only as a mask box for the pixel layer.
 */
async function searchColumn(page: Page) {
  const barBox = (await bar(page).boundingBox())!;
  const slotBox = (await bar(page).locator('[data-slot="admin-topbar-search"]').boundingBox())!;
  await page.evaluate(
    ({ x, y, width, height }) => {
      const probe = document.createElement("div");
      probe.dataset.testProbe = "search-column";
      Object.assign(probe.style, {
        position: "absolute",
        left: `${x + window.scrollX}px`,
        top: `${y + window.scrollY}px`,
        width: `${width}px`,
        height: `${height}px`,
        pointerEvents: "none",
      });
      document.body.append(probe);
    },
    { x: slotBox.x - 40, y: barBox.y, width: slotBox.width + 80, height: barBox.height },
  );
  return page.locator('[data-test-probe="search-column"]');
}

for (const theme of themes) {
  test(`[ADM-014] AdminTopbar matches Figma strict layer in ${theme.mode}/${theme.accent}`, async ({
    page,
  }) => {
    await page.goto("/dev/components#admin-topbar");
    await expectMatchesFigma(bar(page), adminTopbarFigma.root, theme);
    // The Figma search field (adminTopbarFigma.search, 300x36) is replaced by the owner-chosen Search Card
    // (OD-124, ADM-025): pin its resting box instead, 300x50, radius 26, centred in the 64px bar.
    await expect(card(page)).toHaveCSS("opacity", "1"); // the card's entrance fade has settled
    const barBox = (await bar(page).boundingBox())!;
    const slotBox = (await bar(page).locator('[data-slot="admin-topbar-search"]').boundingBox())!;
    const cardBox = (await card(page).boundingBox())!;
    expect(slotBox.width).toBe(adminTopbarFigma.search.width);
    expect(cardBox.width).toBeCloseTo(300, 2);
    expect(cardBox.height).toBeCloseTo(50, 2);
    expect(cardBox.x).toBeCloseTo(slotBox.x, 2);
    expect(cardBox.y - barBox.y).toBeCloseTo(7, 2);
    expect(barBox.height).toBe(64);
    const style = await card(page).evaluate((el) => {
      const cs = getComputedStyle(el);
      return { radius: cs.borderTopLeftRadius, background: cs.backgroundColor };
    });
    expect(style).toEqual({ radius: "26px", background: restingCard[theme.mode] });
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
    // Figma draws View site at y = 13.5 (both edges split over two pixel rows); Chrome snaps it to whole pixels.
    // Its box is masked and pinned by the strict layer instead. The search column is masked as well: Figma draws
    // the 300x36 field there, the bar holds the owner-chosen Search Card (OD-124) whose 300x50 pill and soft
    // shadow differ from it by design; the strict layer pins the pill. The baseline image is unchanged.
    maskElements: [await searchColumn(page), bar(page).locator('[data-slot="button"]')],
    iconBudget: TOPBAR_ICON_BUDGET,
  });
});

test("[ADM-014] [ADM-025] AdminTopbar displays breadcrumb, the Search Card with its shortcut hint and View site link", async ({
  page,
}) => {
  await page.goto("/dev/components#admin-topbar");
  await expect(bar(page).getByText("Content", { exact: true })).toBeVisible();
  await expect(bar(page).getByText("Experience", { exact: true })).toBeVisible();
  await expect(card(page).locator("kbd")).toHaveText(/^(⌘K|Ctrl K)$/);
  await expect(
    bar(page).getByRole("combobox", { name: "Search or jump to admin pages" }),
  ).toHaveAttribute("placeholder", "Search");
  const link = bar(page).getByRole("link", { name: /View site/i });
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", /noopener/);
});
