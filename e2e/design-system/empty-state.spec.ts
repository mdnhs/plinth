import { expect, test, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import {
  emptyStateFigma,
  emptyStateTitleWidth,
} from "../../src/shared/ui/empty-state/empty-state.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const themes: E2eTheme[] = [
  light,
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];

const frame = (page: Page) => page.locator('[data-figma="empty-state"]');
const root = (page: Page) => frame(page).locator('[data-slot="empty-state"]');
const part = (page: Page, slot: string) => root(page).locator(`[data-slot="empty-state-${slot}"]`);

for (const theme of themes) {
  test(`[DSN-073] empty state matches Figma in ${theme.mode}/${theme.accent}`, async ({ page }) => {
    await page.goto("/dev/components#empty-state");
    await expectMatchesFigma(root(page), emptyStateFigma.root, theme);
    await expectMatchesFigma(part(page, "icon"), emptyStateFigma.iconWrap, theme);
    await expectMatchesFigma(part(page, "title"), emptyStateFigma.title, theme);
    await expectMatchesFigma(part(page, "description"), emptyStateFigma.description, theme);
    await expectMatchesFigma(
      part(page, "action").getByRole("button"),
      emptyStateFigma.action,
      theme,
    );
  });
}

test("[DSN-072] the empty state matches the Figma baseline outside its text", async ({ page }) => {
  await page.goto("/dev/components#empty-state");
  await applyTheme(page, light);
  // Figma centres the 169px action in the 472px column at x = 175.5 and draws its border on two blended
  // columns; Chrome snaps it to whole pixels (101 differing pixels, all on the button). The button is
  // masked here; its size, border, fill, radius, text style and the 175.5 position are asserted strictly
  // (DSN-073 tests above), its pixels by the button-outline-default baseline, its icon below.
  // The 24px inbox icon differs in 12 anti-aliased pixels (budget 8 + 4 = 12, no headroom), so it gets
  // iconBudget 6 (8 + 6 = 14); its size, position and colour are asserted strictly.
  await expectScreenshotMatchesFigma(frame(page), "empty-state", {
    maskElements: [part(page, "action").getByRole("button")],
    iconBudget: 6,
  });
});

test("[DSN-073] parts sit at the Figma positions and the icon is 24px", async ({ page }) => {
  await page.goto("/dev/components#empty-state");
  const o = (await root(page).boundingBox())!;
  const at = async (slot: string) => {
    const b = (await part(page, slot).boundingBox())!;
    return [b.x - o.x, b.y - o.y];
  };
  // Figma 87:904: Icon wrap (236, 48), Body (24, 139), Action (175.5, 195); Title y = 108.
  expect(await at("icon")).toEqual([236, 48]);
  expect((await at("title"))[1]).toBe(108);
  expect(await at("description")).toEqual([24, 139]);
  const action = (await part(page, "action").getByRole("button").boundingBox())!;
  expect([action.x - o.x, action.y - o.y]).toEqual([175.5, 195]);
  const copy = (await part(page, "action").locator("svg").boundingBox())!;
  // Leading icon I87:911;64:1003: 16px after the 1px border and the 16px padding (17, 12), as in Button.
  expect([copy.x - action.x, copy.y - action.y, copy.width, copy.height]).toEqual([17, 12, 16, 16]);
  const icon = (await part(page, "icon").locator("svg").boundingBox())!;
  expect([icon.x - o.x, icon.y - o.y, icon.width, icon.height]).toEqual([248, 60, 24, 24]);
});

test("[DSN-072] the title's natural width is Figma's whole-pixel width rounded down by at most 1px", async ({
  page,
}) => {
  await page.goto("/dev/components#empty-state");
  const width = await part(page, "title").evaluate((el) => el.getBoundingClientRect().width);
  expect(width).toBeGreaterThan(emptyStateTitleWidth - 1);
  expect(width).toBeLessThanOrEqual(emptyStateTitleWidth);
});

test("[DSN-074] the action is reachable by keyboard with the focus ring; the icon is decorative", async ({
  page,
}) => {
  await page.goto("/dev/components#empty-state");
  await applyTheme(page, light);
  const button = part(page, "action").getByRole("button", { name: "Copy portfolio link" });
  await button.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(button).toBeFocused();
  expect(await button.evaluate((el) => getComputedStyle(el).boxShadow)).toMatch(/0px 0px 0px 3px/);
  await expect(part(page, "icon").locator("svg")).toHaveAttribute("aria-hidden", "true");
});
