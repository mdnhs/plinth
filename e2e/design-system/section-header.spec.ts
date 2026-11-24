import { expect, test, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import { sectionHeaderFigma } from "../../src/shared/ui/section-header/section-header.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const themes: E2eTheme[] = [
  { mode: "light", accent: "green" },
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];
const frame = (page: Page) => page.locator('[data-figma="section-header"]');

test.beforeEach(async ({ page }) => {
  await page.goto("/dev/components#section-header");
});

test("[DSN-018] matches the Figma baseline outside its text", async ({ page }) => {
  await applyTheme(page, light);
  await expectScreenshotMatchesFigma(frame(page), "section-header");
});

for (const theme of themes) {
  test(`[DSN-019] matches Figma in ${theme.mode}/${theme.accent}`, async ({ page }) => {
    const root = frame(page).locator("> div");
    await expectMatchesFigma(root, sectionHeaderFigma.root, theme);
    await expectMatchesFigma(
      frame(page).getByRole("heading", { level: 2 }),
      sectionHeaderFigma.title,
      theme,
    );
    await expectMatchesFigma(
      frame(page).getByText("One line that says what this section shows."),
      sectionHeaderFigma.subtitle,
      theme,
    );
  });
}

test("[DSN-018] default hides the suffix; the full instance shows suffix and action", async ({
  page,
}) => {
  await expect(frame(page).locator("p")).toHaveCount(1);
  await expect(frame(page).getByRole("link")).toHaveCount(0);
  const full = page.locator('[data-figma="section-header-full"]');
  await expect(full.locator("p")).toHaveCount(2);
  await expect(full.getByRole("link", { name: "View all" })).toBeVisible();
});

for (const theme of themes) {
  test(`[DSN-019] suffix and action match Figma in ${theme.mode}/${theme.accent}`, async ({
    page,
  }) => {
    const full = page.locator('[data-figma="section-header-full"]');
    await expectMatchesFigma(full.getByText("·  suffix"), sectionHeaderFigma.suffix, theme);
    await expectMatchesFigma(full.getByRole("link"), sectionHeaderFigma.action, theme);
    // Right aligned: the action ends 32px (the root padding) from the right edge.
    const [root, action] = await Promise.all([
      full.locator("> div").boundingBox(),
      full.getByRole("link").boundingBox(),
    ]);
    expect(root!.x + root!.width - (action!.x + action!.width)).toBeCloseTo(32, 0);
  });
}

test("[DSN-020] exposes the title as a level-2 heading and no focusable element", async ({
  page,
}) => {
  await expect(frame(page).getByRole("heading", { level: 2, name: "Section" })).toBeVisible();
  expect(await frame(page).locator("a, button, input, [tabindex]").count()).toBe(0);
});
