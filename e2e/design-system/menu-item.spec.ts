import { expect, test, type Page } from "@playwright/test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import { menuItemFigma, menuItemLayout } from "../../src/shared/ui/menu-item/menu-item.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const themes: E2eTheme[] = [
  light,
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];
const states = ["default", "hover", "destructive"] as const;

const frame = (page: Page, s: string) => page.locator(`[data-figma="menu-item-${s}"]`);
const item = (page: Page, s: string) => frame(page, s).locator('[data-slot="menu-item"]');

async function force(page: Page, s: string, theme: E2eTheme) {
  await page.goto("/dev/components#menu-item");
  await applyTheme(page, theme);
  if (s === "hover") await item(page, s).hover();
  else await page.mouse.move(0, 0);
}

for (const s of states) {
  for (const theme of themes) {
    test(`[DSN-079] menu item ${s} matches Figma in ${theme.mode}/${theme.accent}`, async ({
      page,
    }) => {
      await force(page, s, theme);
      await expectMatchesFigma(item(page, s), menuItemFigma[s], theme);
      const label = item(page, s).locator('[data-slot="menu-item-label"]');
      await expectMatchesFigma(
        label,
        { ...menuItemFigma.label, color: menuItemFigma[s].color },
        theme,
      );
      // The icon takes the row colour (currentColor): foreground, destructive for Destructive.
      const icon = item(page, s).locator("svg");
      const [iconColor, rowColor] = await Promise.all([
        icon.evaluate((el) => getComputedStyle(el).color),
        item(page, s).evaluate((el) => getComputedStyle(el).color),
      ]);
      expect(iconColor).toBe(rowColor);
    });
  }

  test(`[DSN-078] menu item ${s} matches the Figma baseline outside its text`, async ({ page }) => {
    await force(page, s, light);
    // The 16px pencil-edit-02 is the same path as Figma's (scaled), but Figma snaps its 1.5px strokes to
    // whole pixels while Chrome anti-aliases them: 27 to 29 pixels differ (default budget 8 + 4 = 12),
    // so iconBudget 22 (8 + 22 = 30). The icon's size, position and colour are asserted strictly
    // ([DSN-079] icon colour, [DSN-078] positions); a missing icon still fails (mutation proof).
    await expectScreenshotMatchesFigma(frame(page, s), `menu-item-${s}`, { iconBudget: 22 });
  });
}

test("[DSN-078] the icon and the label sit at the Figma positions", async ({ page }) => {
  await page.goto("/dev/components#menu-item");
  for (const s of states) {
    const o = (await item(page, s).boundingBox())!;
    const box = async (sel: string) => {
      const b = (await item(page, s).locator(sel).boundingBox())!;
      return [b.x - o.x, b.y - o.y, b.width, b.height];
    };
    expect(await box("svg"), s).toEqual([...menuItemLayout.icon]);
    expect(await box('[data-slot="menu-item-label"]'), s).toEqual([...menuItemLayout.label]);
  }
});

test("[DSN-080] keyboard focus shows the project ring without changing the row size", async ({
  page,
}) => {
  await page.goto("/dev/components#menu-item");
  const el = item(page, "default");
  await el.evaluate((e) => e.setAttribute("tabindex", "-1"));
  const before = (await el.boundingBox())!;
  await page.keyboard.press("Tab"); // keyboard modality, so :focus-visible applies to focus()
  await el.focus();
  expect(await el.evaluate((e) => getComputedStyle(e).boxShadow)).toMatch(/0px 0px 0px 3px$/);
  const after = (await el.boundingBox())!;
  // The 1px ring border is absorbed by the -1px margin: the row's outer box grows by 1px each side.
  expect([after.x, after.y, after.width, after.height]).toEqual([
    before.x - 1,
    before.y - 1,
    before.width + 2,
    before.height + 2,
  ]);
});
