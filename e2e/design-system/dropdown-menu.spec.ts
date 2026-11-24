import { expect, test, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import {
  dropdownMenuFigma,
  dropdownMenuLayout,
} from "../../src/shared/ui/dropdown-menu/dropdown-menu.figma";
import { menuItemFigma } from "../../src/shared/ui/menu-item/menu-item.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const dark: E2eTheme = { mode: "dark", accent: "green" };
const themes: E2eTheme[] = [light, dark, { mode: "light", accent: "violet" }];

const frame = (page: Page) => page.locator('[data-figma="dropdown-menu"]');
const content = (page: Page) => frame(page).locator('[data-slot="dropdown-menu-content"]');
const rows = (page: Page) => content(page).locator('[data-slot="menu-item"]');
const separator = (page: Page) => content(page).locator('[data-slot="dropdown-menu-separator"]');
// By attribute: while the modal menu is open, Radix hides the rest of the page from the accessibility tree.
const trigger = (page: Page) => page.locator('[data-figma="dropdown-menu-live"] button');
const liveMenu = (page: Page) =>
  page.locator('body > [data-radix-popper-content-wrapper] [data-slot="dropdown-menu-content"]');

/**
 * The Figma node draws "View on site" in the Hover state. Radix focuses the row under the pointer; a click
 * on the menu's trigger first leaves Chrome in pointer modality, so that focus is not :focus-visible (no
 * keyboard ring), as for a user who opened the menu with the mouse (the static menu stays open).
 */
async function hoverSecond(page: Page) {
  await page.getByRole("button", { name: "Row actions (static example)" }).click();
  await rows(page).nth(1).hover();
  await expect(rows(page).nth(1)).toHaveAttribute("data-highlighted", "");
}

for (const theme of themes) {
  test(`[DSN-082] dropdown menu matches Figma in ${theme.mode}/${theme.accent}`, async ({
    page,
  }) => {
    await page.goto("/dev/components#dropdown-menu");
    await applyTheme(page, theme);
    await hoverSecond(page);
    await expectMatchesFigma(content(page), dropdownMenuFigma.content, theme);
    await expectMatchesFigma(separator(page), dropdownMenuFigma.separator, theme);
    const states = ["default", "hover", "default", "default", "destructive"] as const;
    for (const [i, s] of states.entries())
      await expectMatchesFigma(rows(page).nth(i), menuItemFigma[s], theme);
  });
}

test("[DSN-081] the dropdown menu matches the Figma baseline outside its text", async ({
  page,
}) => {
  await page.goto("/dev/components#dropdown-menu");
  await applyTheme(page, light);
  await hoverSecond(page);
  // Figma's Shadow/md bleed renders darker than Chrome's identical box-shadow (Toast, Dialog): only the
  // menu box is compared; the shadow value is checked strictly (DSN-082).
  // The five 16px icons are the Figma paths (scaled) but Figma snaps their 1.5px strokes to whole pixels
  // while Chrome anti-aliases them (Menu Item: 27 to 29 for one icon): 99 pixels differ (default budget
  // 8 + 5 x 4 = 28), so iconBudget 20 (8 + 5 x 20 = 108). Icon sizes are asserted in the positions test,
  // colours by the row colour (DSN-082); a hidden icon still fails (mutation proof).
  await expectScreenshotMatchesFigma(frame(page), "dropdown-menu", {
    maskOutside: content(page),
    iconBudget: 20,
  });
});

test("[DSN-081] rows and the separator sit at the Figma positions; icons are 16px", async ({
  page,
}) => {
  await page.goto("/dev/components#dropdown-menu");
  const o = (await content(page).boundingBox())!;
  const children = content(page).locator(":scope > *");
  await expect(children).toHaveCount(dropdownMenuLayout.length);
  for (const [i, xywh] of dropdownMenuLayout.entries()) {
    const b = (await children.nth(i).boundingBox())!;
    expect([b.x - o.x, b.y - o.y, b.width, b.height], `row ${i}`).toEqual([...xywh]);
  }
  for (const svg of await content(page).locator("svg").all()) {
    const b = (await svg.boundingBox())!;
    expect([b.width, b.height]).toEqual([16, 16]);
  }
});

test("[DSN-083] the static gallery menu does not take focus on page load", async ({ page }) => {
  await page.goto("/dev/components#dropdown-menu");
  await expect(content(page)).toBeVisible();
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
});

test.describe("menu behaviour", () => {
  test("[DSN-083] the trigger has aria-haspopup and aria-expanded; Enter opens with the first item focused", async ({
    page,
  }) => {
    await page.goto("/dev/components#dropdown-menu");
    await expect(trigger(page)).toHaveAttribute("aria-haspopup", "menu");
    await expect(trigger(page)).toHaveAttribute("aria-expanded", "false");
    await trigger(page).focus();
    await page.keyboard.press("Enter");
    await expect(liveMenu(page)).toBeVisible();
    await expect(trigger(page)).toHaveAttribute("aria-expanded", "true");
    const items = liveMenu(page).getByRole("menuitem");
    await expect(items.first()).toBeFocused();
    await expect(items.first()).toHaveAttribute("data-highlighted", "");
    // The focused row is the highlighted row: the Figma Hover fill.
    await expectMatchesFigma(items.first(), menuItemFigma.hover, light);
  });

  test("[DSN-083] arrow keys, Home, End and typeahead move the highlight; Tab stays inside", async ({
    page,
  }) => {
    await page.goto("/dev/components#dropdown-menu");
    await trigger(page).focus();
    await page.keyboard.press("ArrowDown");
    const items = liveMenu(page).getByRole("menuitem");
    await expect(items.first()).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(items.nth(1)).toBeFocused();
    await page.keyboard.press("End");
    await expect(items.last()).toBeFocused();
    await page.keyboard.press("Home");
    await expect(items.first()).toBeFocused();
    await page.keyboard.press("d");
    await expect(items.nth(2)).toBeFocused(); // Duplicate
    await page.keyboard.press("Tab");
    await expect(liveMenu(page)).toBeVisible();
    expect(await liveMenu(page).evaluate((m) => m.contains(document.activeElement))).toBe(true);
  });

  test("[DSN-083] Escape closes it and focus returns to the trigger", async ({ page }) => {
    await page.goto("/dev/components#dropdown-menu");
    await trigger(page).click();
    await expect(liveMenu(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(liveMenu(page)).toHaveCount(0);
    await expect(trigger(page)).toBeFocused();
    await expect(trigger(page)).toHaveAttribute("aria-expanded", "false");
  });

  test("[DSN-083] choosing an item or clicking outside closes it", async ({ page }) => {
    await page.goto("/dev/components#dropdown-menu");
    await trigger(page).click();
    await liveMenu(page).getByRole("menuitem", { name: "Duplicate" }).click();
    await expect(liveMenu(page)).toHaveCount(0);
    await expect(trigger(page)).toBeFocused();
    await trigger(page).click();
    await expect(liveMenu(page)).toBeVisible();
    await page.mouse.click(5, 5);
    await expect(liveMenu(page)).toHaveCount(0);
  });

  for (const theme of [dark, { mode: "light", accent: "violet" } as E2eTheme]) {
    test(`[DSN-082] the portalled menu takes ${theme.mode}/${theme.accent}`, async ({ page }) => {
      await page.goto("/dev/components#dropdown-menu");
      await applyTheme(page, theme);
      await trigger(page).click();
      await expectMatchesFigma(liveMenu(page), dropdownMenuFigma.content, theme);
      const del = liveMenu(page).getByRole("menuitem", { name: "Delete" });
      await expectMatchesFigma(del, menuItemFigma.destructive, theme);
      await del.hover();
      await expectMatchesFigma(del, { ...menuItemFigma.destructive, background: "muted" }, theme);
    });
  }
});
