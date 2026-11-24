import { expect, test, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import { copiedToastFigma } from "../../src/shared/ui/copied-toast/copied-toast.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const themes: E2eTheme[] = [
  { mode: "light", accent: "green" },
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];
const toast = (page: Page, id = "copied-toast") =>
  page.locator(`[data-figma="${id}"]`).getByRole("status");

for (const theme of themes) {
  test(`[DSN-031] toast and check match Figma in ${theme.mode}/${theme.accent}`, async ({
    page,
  }) => {
    await page.goto("/dev/components#copied-toast");
    await expectMatchesFigma(toast(page), copiedToastFigma.root, theme);
    await applyTheme(page, theme);
    await expectMatchesFigma(toast(page).locator("span").first(), copiedToastFigma.check, theme);
  });
}

test("[DSN-030] the toast matches the Figma baseline outside its text", async ({ page }) => {
  await page.goto("/dev/components#copied-toast");
  await applyTheme(page, light);
  // Figma's Shadow/lg bleed renders about twice as dark as Chrome's identical box-shadow (docs/figma-issues.md):
  // the visual layer compares the toast box only; the shadow value is checked by the strict layer.
  const frame = page.locator('[data-figma="copied-toast"]');
  await expectScreenshotMatchesFigma(frame, "copied-toast", {
    maskOutside: frame.getByRole("status"),
  });
});

test("[DSN-030] natural width is Figma's whole-pixel width rounded down by at most 1px", async ({
  page,
}) => {
  await page.goto("/dev/components#copied-toast");
  const width = await toast(page, "copied-toast-natural").evaluate(
    (el) => el.getBoundingClientRect().width,
  );
  expect(width).toBeGreaterThan(copiedToastFigma.root.width - 1);
  expect(width).toBeLessThanOrEqual(copiedToastFigma.root.width);
});

test("[DSN-030] the message is configurable and the tick is 14px", async ({ page }) => {
  await page.goto("/dev/components#copied-toast");
  await expect(toast(page)).toHaveText("Email copied to clipboard");
  await expect(toast(page, "copied-toast-custom")).toHaveText("Link copied");
  const box = await toast(page).locator("svg").boundingBox();
  expect([box?.width, box?.height]).toEqual([14, 14]);
});

test("[DSN-032] it is a status region, not focusable, with a decorative check", async ({
  page,
}) => {
  await page.goto("/dev/components#copied-toast");
  await expect(toast(page)).toHaveAttribute("role", "status");
  await expect(toast(page).locator("svg")).toHaveAttribute("aria-hidden", "true");
  expect(await toast(page).evaluate((el) => el.tabIndex)).toBe(-1);
});
