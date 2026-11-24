import { expect, test, type Page } from "@playwright/test";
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
    await expectMatchesFigma(frame(page).getByText("· suffix"), sectionHeaderFigma.eyebrow, theme);
    await expectMatchesFigma(
      frame(page).getByText("One line that says what this section shows."),
      sectionHeaderFigma.description,
      theme,
    );
  });
}

test("[DSN-020] exposes the title as a level-2 heading and no focusable element", async ({
  page,
}) => {
  await expect(frame(page).getByRole("heading", { level: 2, name: "Section" })).toBeVisible();
  expect(await frame(page).locator("a, button, input, [tabindex]").count()).toBe(0);
});
