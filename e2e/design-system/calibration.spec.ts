import { expect, test } from "@playwright/test";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";

// DSN-010: visual layer calibration. The baselines are Figma screenshots written by
// `pnpm figma:baselines` (e2e/figma-baseline/manifest.json); the tolerance in playwright.config.ts
// (threshold 0.01, maxDiffPixelRatio 0.024) was measured on these two subjects, see docs/testing.md.
// TEMPORARY subjects: the hand-built calibration entry; Task 8/10 move this onto the real Button/Input.

const subject = (page: import("@playwright/test").Page, id: string) =>
  page.locator(`[data-calibration="${id}"]`);

test.beforeEach(async ({ page }) => {
  await page.goto("/dev/components#calibration");
});

test("[DSN-010] the calibration Button matches Figma 59:366 within the global tolerance", async ({
  page,
}) => {
  await expectScreenshotMatchesFigma(subject(page, "button"), "calibration-button");
});

test("[DSN-010] the calibration Input matches Figma 87:661 within the global tolerance", async ({
  page,
}) => {
  await expectScreenshotMatchesFigma(subject(page, "input"), "calibration-input");
});

test.describe("[DSN-010] one palette step off fails the comparison", () => {
  // Comparing a deliberately wrong element against a baseline must never rewrite that baseline.
  test.beforeEach(({}, testInfo) => {
    test.skip(
      testInfo.config.updateSnapshots !== "none",
      "would overwrite the Figma baseline with a wrong image",
    );
  });

  test("primary zinc 900 -> 800 on the Button", async ({ page }) => {
    await expect(
      expectScreenshotMatchesFigma(subject(page, "button-off-by-one"), "calibration-button", {
        timeout: 2_000,
      }),
    ).rejects.toThrow(/pixels \(ratio/);
  });

  test("background white -> zinc 50 on the Input", async ({ page }) => {
    await expect(
      expectScreenshotMatchesFigma(subject(page, "input-off-by-one"), "calibration-input", {
        timeout: 2_000,
      }),
    ).rejects.toThrow(/pixels \(ratio/);
  });
});
