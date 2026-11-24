import { expect, test, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import { navLinkFigma } from "../../src/shared/ui/nav-link/nav-link.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const themes: E2eTheme[] = [
  { mode: "light", accent: "green" },
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];
const frame = (page: Page, v: string) => page.locator(`[data-figma="nav-link-${v}"]`);
const link = (page: Page, v: string) => frame(page, v).getByRole("link");

async function force(page: Page, variant: string, theme: E2eTheme) {
  await page.goto("/dev/components#nav-link");
  await applyTheme(page, theme);
  if (variant === "hover") await link(page, variant).hover();
  if (variant === "focus") await link(page, variant).focus();
}

for (const variant of ["default", "active", "hover", "focus"] as const) {
  for (const theme of themes) {
    test(`[DSN-013] ${variant} matches Figma in ${theme.mode}/${theme.accent}`, async ({
      page,
    }) => {
      await force(page, variant, theme);
      await expectMatchesFigma(link(page, variant), navLinkFigma[variant], theme);
    });
  }

  test(`[DSN-012] ${variant} matches the Figma baseline outside its text`, async ({ page }) => {
    await force(page, variant, light);
    await expectScreenshotMatchesFigma(frame(page, variant), `nav-link-${variant}`);
  });
}

test("[DSN-012] resting links have no border; active has the 4px brand indicator", async ({
  page,
}) => {
  await page.goto("/dev/components#nav-link");
  for (const v of ["default", "active", "hover"]) {
    const width = await link(page, v).evaluate((el) => getComputedStyle(el).borderTopWidth);
    expect(width, v).toBe("0px");
  }
  const indicator = link(page, "active").locator("[data-indicator]");
  const [bar, host] = await Promise.all([
    indicator.boundingBox(),
    link(page, "active").boundingBox(),
  ]);
  expect(bar!.height).toBe(navLinkFigma.indicator.height);
  expect(bar!.x - host!.x).toBeCloseTo(12, 1);
  expect(host!.x + host!.width - (bar!.x + bar!.width)).toBeCloseTo(12, 1);
  expect(bar!.y + bar!.height).toBeCloseTo(host!.y + host!.height, 1);
  const css = await indicator.evaluate((el) => {
    const s = getComputedStyle(el);
    return [
      s.backgroundColor,
      s.borderTopLeftRadius,
      s.borderTopRightRadius,
      s.borderBottomLeftRadius,
    ];
  });
  // brand (green accent, Light) = rgb(34, 197, 94); radius 4px on the top corners only.
  expect(css).toEqual(["rgb(34, 197, 94)", "4px", "4px", "0px"]);
  await expect(link(page, "default").locator("[data-indicator]")).toHaveCount(0);
});

test("[DSN-014] focus shows the project ring without moving the layout", async ({ page }) => {
  await page.goto("/dev/components#nav-link");
  const target = link(page, "focus-ring");
  const before = await frame(page, "focus-ring").boundingBox();
  const leftBefore = await target.evaluate((el) => el.getBoundingClientRect().x);
  await page.keyboard.press("Tab");
  await target.focus();
  await expect(target).toBeFocused();
  const shadow = await target.evaluate((el) => getComputedStyle(el).boxShadow);
  expect(shadow).toMatch(/^color\(srgb 0\.133333 0\.772549 0\.368627 \/ 0\.3\) 0px 0px 0px 3px$/);
  expect(await frame(page, "focus-ring").boundingBox()).toEqual(before);
  expect(await target.evaluate((el) => el.getBoundingClientRect().x)).toBe(leftBefore - 1);
});

test("[DSN-014] role, name and aria-current", async ({ page }) => {
  await page.goto("/dev/components#nav-link");
  await expect(page.getByRole("link", { name: "Link", exact: true }).first()).toBeVisible();
  await expect(link(page, "active")).toHaveAttribute("aria-current", "page");
  await expect(link(page, "default")).not.toHaveAttribute("aria-current", /.*/);
});

test("[DSN-013] natural widths are Figma's whole-pixel text widths rounded down by at most 1px", async ({
  page,
}) => {
  await page.goto("/dev/components#nav-link");
  const [plain, active] = await page
    .locator('[data-figma="nav-link-natural"]')
    .getByRole("link")
    .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().width));
  // Figma rounds text boxes up: (width - 1, width] (docs/figma-issues.md).
  expect(plain).toBeGreaterThan(navLinkFigma.default.width - 1);
  expect(plain).toBeLessThanOrEqual(navLinkFigma.default.width);
  expect(active).toBeGreaterThan(navLinkFigma.active.width - 1);
  expect(active).toBeLessThanOrEqual(navLinkFigma.active.width);
});
