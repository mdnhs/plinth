import { expect, test, type Page } from "@playwright/test";
import { compareWithFigma, expectScreenshotMatchesFigma } from "../support/figma-screenshot";

// DSN-010: visual layer calibration against the Figma baselines written by `pnpm figma:baselines`
// (Button 59:366, Input 87:661). Text is masked (checked by the strict layer); everything else must
// match within the counted budgets of e2e/support/figma-pixels.ts. See docs/testing.md.
// TEMPORARY subjects: the hand-built calibration entry; Task 8/10 move this onto the real Button/Input.

const subject = (page: Page, id: string) => page.locator(`[data-calibration="${id}"]`);

test.beforeEach(async ({ page }) => {
  await page.goto("/dev/components#calibration");
});

test("[DSN-010] the calibration Button matches Figma 59:366 outside its text", async ({ page }) => {
  await expectScreenshotMatchesFigma(subject(page, "button"), "calibration-button");
});

test("[DSN-010] the calibration Input matches Figma 87:661 outside its text", async ({ page }) => {
  await expectScreenshotMatchesFigma(subject(page, "input"), "calibration-input");
});

test.describe("[DSN-010] the visual layer catches non-text defects", () => {
  const cases = [
    [
      "primary one palette step lighter (zinc 900 -> 800)",
      "button-off-by-one",
      "calibration-button",
    ],
    ["trailing icon missing", "button-no-icon", "calibration-button"],
    [
      "background one palette step darker (white -> zinc 50)",
      "input-off-by-one",
      "calibration-input",
    ],
    ["1px border missing (transparent, same size)", "input-no-border", "calibration-input"],
  ] as const;
  for (const [label, id, baseline] of cases) {
    test(label, async ({ page }) => {
      await expect(expectScreenshotMatchesFigma(subject(page, id), baseline)).rejects.toThrow(
        /non-text pixels differ from Figma/,
      );
    });
  }
});

test("[DSN-010] text-only differences do not fail: unmasked they exceed the budget, masked they pass", async ({
  page,
}) => {
  for (const [id, baseline] of [
    ["button", "calibration-button"],
    ["input", "calibration-input"],
  ] as const) {
    const masked = await compareWithFigma(subject(page, id), baseline);
    expect(masked.pass, id).toBe(true);
    // Same comparison with no text mask: glyph rasterization differences alone break the budget.
    const unmasked = await compareWithFigma(subject(page, id), baseline, { maskText: false });
    expect(unmasked.pass, id).toBe(false);
    expect(unmasked.otherPixels, id).toBeGreaterThan(unmasked.otherBudget);
  }
});

test("[DSN-010] a missing baseline fails with instructions instead of being written", async ({
  page,
}) => {
  await expect(
    expectScreenshotMatchesFigma(subject(page, "button"), "no-such-node"),
  ).rejects.toThrow(/pnpm figma:baselines no-such-node/);
});
