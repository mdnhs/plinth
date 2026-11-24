import { expect, test, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import type { E2eTheme } from "../support/theme";
import { textareaFigma } from "../../src/shared/ui/textarea/textarea.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const themes: E2eTheme[] = [
  light,
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];
const RING = /color\(srgb 0\.133333 0\.772549 0\.368627 \/ 0\.3\) 0px 0px 0px 3px$/;
const RING_ERROR = /rgba\(220, 38, 38, 0\.2\) 0px 0px 0px 3px$/;

const frame = (page: Page, v = "") => page.locator(`[data-figma="textarea${v}"]`);
const area = (page: Page, v = "") => frame(page, v).locator("textarea");

for (const theme of themes) {
  test(`[DSN-046] matches Figma in ${theme.mode}/${theme.accent}`, async ({ page }) => {
    await page.goto("/dev/components#textarea");
    const f = frame(page);
    await expectMatchesFigma(f.locator('[data-slot="textarea-field"]'), textareaFigma.frame, theme);
    await expectMatchesFigma(f.locator('[data-slot="textarea-label"]'), textareaFigma.label, theme);
    await expectMatchesFigma(
      f.locator('[data-slot="textarea-counter"]'),
      textareaFigma.counter,
      theme,
    );
    await expectMatchesFigma(f.locator("textarea"), textareaFigma.box, theme);
    await expectMatchesFigma(
      f.locator('[data-slot="textarea-helper"]'),
      textareaFigma.helper,
      theme,
    );
    await expectMatchesFigma(area(page, "-error"), textareaFigma["error-box"], theme);
    await expectMatchesFigma(area(page, "-disabled"), textareaFigma["disabled-box"], theme);
  });
}

test("[DSN-045] matches the Figma baseline outside its text", async ({ page }) => {
  await page.goto("/dev/components#textarea");
  await expectScreenshotMatchesFigma(frame(page), "textarea");
});

test("[DSN-045] the label row is 18 high and the counter sits at the right edge", async ({
  page,
}) => {
  await page.goto("/dev/components#textarea");
  const row = frame(page).locator('[data-slot="textarea-label"]').locator("..");
  expect((await row.boundingBox())?.height).toBe(18);
  const counter = (await frame(page).locator('[data-slot="textarea-counter"]').boundingBox())!;
  const outer = (await frame(page).boundingBox())!;
  expect(counter.x + counter.width).toBeCloseTo(outer.x + outer.width, 1);
});

test("[DSN-045] the box keeps 88px for short text and grows for long text", async ({ page }) => {
  await page.goto("/dev/components#textarea");
  expect((await area(page).boundingBox())?.height).toBe(88);
  expect((await area(page, "-grow").boundingBox())!.height).toBeGreaterThan(88);
});

test("[DSN-047] keyboard focus shows the ring, the error variant the error ring; disabled is skipped", async ({
  page,
}) => {
  await page.goto("/dev/components#textarea");
  await area(page).focus();
  expect(await area(page).evaluate((el) => getComputedStyle(el).boxShadow)).toMatch(RING);
  await area(page, "-error").focus();
  expect(await area(page, "-error").evaluate((el) => getComputedStyle(el).boxShadow)).toMatch(
    RING_ERROR,
  );
  await expect(area(page, "-disabled")).toBeDisabled();
  await expect(area(page, "-error")).toHaveAttribute("aria-invalid", "true");
  await expect(area(page)).toHaveAccessibleName("Summary");
});
