import { expect, test, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import { textLinkFigma } from "../../src/shared/ui/text-link/text-link.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const themes: E2eTheme[] = [
  { mode: "light", accent: "green" },
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];
const frame = (page: Page, v: string) => page.locator(`[data-figma="text-link-${v}"]`);
const link = (page: Page, v: string) => frame(page, v).getByRole("link");

async function force(page: Page, variant: string, theme: E2eTheme) {
  await page.goto("/dev/components#text-link");
  await applyTheme(page, theme);
  if (variant === "hover") await link(page, variant).hover();
  if (variant === "focus") await link(page, variant).focus();
}

for (const variant of ["default", "hover", "focus"] as const) {
  for (const theme of themes) {
    test(`[DSN-016] ${variant} matches Figma in ${theme.mode}/${theme.accent}`, async ({
      page,
    }) => {
      await force(page, variant, theme);
      await expectMatchesFigma(link(page, variant), textLinkFigma[variant], theme);
    });
  }

  test(`[DSN-015] ${variant} matches the Figma baseline outside its text`, async ({ page }) => {
    await force(page, variant, light);
    await expectScreenshotMatchesFigma(frame(page, variant), `text-link-${variant}`);
  });
}

test("[DSN-015] the arrow icon is 16px and follows the text colour", async ({ page }) => {
  await force(page, "hover", light);
  const svg = link(page, "hover").locator("svg");
  const box = await svg.boundingBox();
  expect([box?.width, box?.height]).toEqual([16, 16]);
  const [text, stroke] = await link(page, "hover").evaluate((el) => [
    getComputedStyle(el).color,
    getComputedStyle(el.querySelector("path")!).stroke,
  ]);
  expect(stroke).toBe(text);
});

test("[DSN-017] focus shows the project ring without moving the layout", async ({ page }) => {
  await page.goto("/dev/components#text-link");
  const target = link(page, "focus-ring");
  const before = await frame(page, "focus-ring").boundingBox();
  await page.keyboard.press("Tab");
  await target.focus();
  await expect(target).toBeFocused();
  const shadow = await target.evaluate((el) => getComputedStyle(el).boxShadow);
  expect(shadow).toMatch(/^color\(srgb 0\.133333 0\.772549 0\.368627 \/ 0\.3\) 0px 0px 0px 3px$/);
  expect(await frame(page, "focus-ring").boundingBox()).toEqual(before);
});

test("[DSN-017] external opens in a new tab safely, internal does not", async ({ page }) => {
  await page.goto("/dev/components#text-link");
  const ext = link(page, "external");
  await expect(ext).toHaveAttribute("target", "_blank");
  await expect(ext).toHaveAttribute("rel", "noopener noreferrer");
  await expect(link(page, "default")).not.toHaveAttribute("target", /.*/);
  await expect(ext).toHaveAccessibleName("View details");
});

test("[DSN-016] natural width is Figma's whole-pixel width rounded down by at most 1px", async ({
  page,
}) => {
  await page.goto("/dev/components#text-link");
  const width = await link(page, "external").evaluate((el) => el.getBoundingClientRect().width);
  expect(width).toBeGreaterThan(textLinkFigma.default.width - 1);
  expect(width).toBeLessThanOrEqual(textLinkFigma.default.width);
});
