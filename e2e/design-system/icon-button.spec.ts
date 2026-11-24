import { expect, test, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import {
  iconButtonFigma,
  iconButtonIconSize,
} from "../../src/shared/ui/icon-button/icon-button.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const themes: E2eTheme[] = [
  { mode: "light", accent: "green" },
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];
const frame = (page: Page, v: string) => page.locator(`[data-figma="icon-button-${v}"]`);
const button = (page: Page, v: string) => frame(page, v).getByRole("button");
const RING = /^color\(srgb 0\.133333 0\.772549 0\.368627 \/ 0\.3\) 0px 0px 0px 3px$/;

async function force(page: Page, size: string, state: string, theme: E2eTheme) {
  await page.goto("/dev/components#icon-button");
  await applyTheme(page, theme);
  const target = button(page, `${size}-${state}`);
  if (state === "hover") await target.hover();
  if (state === "pressed") {
    await target.hover();
    await page.mouse.down();
  }
  if (state === "focus") await target.focus();
}

for (const size of ["lg", "md", "sm"] as const) {
  for (const state of ["default", "hover", "focus", "pressed"] as const) {
    for (const theme of themes) {
      test(`[DSN-028] ${size} ${state} matches Figma in ${theme.mode}/${theme.accent}`, async ({
        page,
      }) => {
        await force(page, size, state, theme);
        await expectMatchesFigma(
          button(page, `${size}-${state}`),
          iconButtonFigma[size][state],
          theme,
        );
      });
    }

    test(`[DSN-027] ${size} ${state} matches the Figma baseline outside its icon`, async ({
      page,
    }) => {
      await force(page, size, state, light);
      await expectScreenshotMatchesFigma(
        frame(page, `${size}-${state}`),
        `icon-button-${size}-${state}`,
      );
    });
  }

  test(`[DSN-027] ${size} icon is ${iconButtonIconSize[size]}px`, async ({ page }) => {
    await page.goto("/dev/components#icon-button");
    const box = await button(page, `${size}-default`).locator("svg").boundingBox();
    expect([box?.width, box?.height]).toEqual([iconButtonIconSize[size], iconButtonIconSize[size]]);
  });

  test(`[DSN-029] ${size} keyboard focus shows the 3px accent ring and the label names it`, async ({
    page,
  }) => {
    await page.goto("/dev/components#icon-button");
    const target = button(page, `${size}-focus-ring`);
    await page.keyboard.press("Tab");
    await target.focus();
    await expect(target).toBeFocused();
    await expect(target).toHaveAccessibleName(`Next ${size} ring`);
    expect(await target.evaluate((el) => getComputedStyle(el).boxShadow)).toMatch(RING);
  });
}

test("[DSN-027] the Large 22px glyph keeps a 1.5px rendered stroke like Figma", async ({
  page,
}) => {
  await page.goto("/dev/components#icon-button");
  const svg = button(page, "lg-default").locator("svg");
  const rendered = await svg.evaluate((el) => {
    const stroke = parseFloat(el.querySelector("[stroke-width]")!.getAttribute("stroke-width")!);
    const scale = el.getBoundingClientRect().width / 24;
    return stroke * scale;
  });
  expect(rendered).toBeCloseTo(1.5, 2);
});
