import { expect, test, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import { statCardFigma } from "../../src/shared/ui/stat-card/stat-card.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const themes: E2eTheme[] = [
  light,
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];

const frame = (page: Page, v = "") => page.locator(`[data-figma="stat-card${v}"]`);
const card = (page: Page, v = "") => frame(page, v).locator('[data-slot="stat-card"]');

for (const theme of themes) {
  test(`[DSN-094] matches Figma in ${theme.mode}/${theme.accent}`, async ({ page }) => {
    await page.goto("/dev/components#stat-card");
    await expectMatchesFigma(card(page), statCardFigma.card, theme);
    await expectMatchesFigma(
      card(page).locator('[data-slot="stat-card-label"]'),
      statCardFigma.label,
      theme,
    );
    await expectMatchesFigma(
      card(page).locator('[data-slot="stat-card-value"]'),
      statCardFigma.value,
      theme,
    );
    await expectMatchesFigma(
      card(page).locator('[data-slot="stat-card-hint"]'),
      statCardFigma.hint,
      theme,
    );
    await expectMatchesFigma(
      card(page).locator('[data-slot="stat-card-icon"]'),
      statCardFigma.icon,
      theme,
    );
  });
}

test("[DSN-093] matches the Figma baseline outside its text", async ({ page }) => {
  await page.goto("/dev/components#stat-card");
  await applyTheme(page, light);
  // Frame on the canvas grey (the export's corner pixels); the 14px radius and 1px border are also strict.
  await expectScreenshotMatchesFigma(frame(page), "stat-card");
});

test("[DSN-093] the layers sit where Figma puts them: label (21, 21), icon x = 200, value y = 47, hint y = 91", async ({
  page,
}) => {
  await page.goto("/dev/components#stat-card");
  const c = (await card(page).boundingBox())!;
  const rel = async (slot: string) => {
    const b = (await card(page).locator(`[data-slot="${slot}"]`).boundingBox())!;
    return [b.x - c.x, b.y - c.y, b.width];
  };
  expect((await rel("stat-card-label")).slice(0, 2)).toEqual([21, 21]);
  expect((await rel("stat-card-label"))[2]).toBe(192);
  expect((await rel("stat-card-icon")).slice(0, 2)).toEqual([221, 21]);
  expect((await rel("stat-card-value")).slice(0, 2)).toEqual([21, 47]);
  expect((await rel("stat-card-hint")).slice(0, 2)).toEqual([21, 91]);
  expect((await rel("stat-card-hint"))[2]).toBe(218);
});

test("[DSN-093] without a hint and an icon those rows are left out", async ({ page }) => {
  await page.goto("/dev/components#stat-card");
  const bare = card(page, "-bare");
  await expect(bare.locator('[data-slot="stat-card-hint"]')).toHaveCount(0);
  await expect(bare.locator("svg")).toHaveCount(0);
  await expect(bare.locator('[data-slot="stat-card-value"]')).toHaveText("14");
});

test("[DSN-095] the card is not interactive and the icon is decorative", async ({ page }) => {
  await page.goto("/dev/components#stat-card");
  await expect(card(page).locator("button, a, [tabindex]")).toHaveCount(0);
  await expect(card(page).locator("svg")).toHaveAttribute("aria-hidden", "true");
});
