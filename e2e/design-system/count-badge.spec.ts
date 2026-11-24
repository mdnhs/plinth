import { expect, test, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import { countBadgeFigma } from "../../src/shared/ui/count-badge/count-badge.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const themes: E2eTheme[] = [
  light,
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];
const tones = ["brand", "neutral"] as const;

const frame = (page: Page, v: string) => page.locator(`[data-figma="count-badge-${v}"]`);
const badge = (page: Page, v: string) =>
  frame(page, v).locator('[data-slot="count-badge"]').first();

for (const theme of themes) {
  for (const tone of tones) {
    test(`[DSN-100] ${tone} matches Figma in ${theme.mode}/${theme.accent}`, async ({ page }) => {
      await page.goto("/dev/components#count-badge");
      await expectMatchesFigma(badge(page, tone), countBadgeFigma[tone], theme);
    });
  }
}

for (const tone of tones) {
  test(`[DSN-099] ${tone} matches the Figma baseline outside its text`, async ({ page }) => {
    await page.goto("/dev/components#count-badge");
    await applyTheme(page, light);
    await expectScreenshotMatchesFigma(frame(page, tone), `count-badge-${tone}`);
  });
}

test("[DSN-099] a wider count grows the pill (min width 18, no cap) and stays a pill", async ({
  page,
}) => {
  await page.goto("/dev/components#count-badge");
  const wide = frame(page, "wide").locator('[data-slot="count-badge"]');
  await expect(wide.first()).toHaveText("128");
  const w = (await wide.first().boundingBox())!;
  expect(w.width).toBeGreaterThan(24);
  expect(w.height).toBe(18);
  const zero = (await wide.nth(1).boundingBox())!;
  expect(zero.width).toBeGreaterThanOrEqual(18);
  expect(await wide.first().evaluate((el) => getComputedStyle(el).borderTopLeftRadius)).toBe(
    "9999px",
  );
});

test("[DSN-101] the number stays visible when colours are forced; the pill gets an outline", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/dev/components#count-badge");
  await expect(badge(page, "brand")).toHaveText("2");
  expect(await badge(page, "brand").evaluate((el) => getComputedStyle(el).outlineStyle)).toBe(
    "solid",
  );
});
