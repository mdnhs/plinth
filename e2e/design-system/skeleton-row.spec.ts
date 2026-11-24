import { expect, test, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import { skeletonRowFigma } from "../../src/shared/ui/skeleton-row/skeleton-row.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const themes: E2eTheme[] = [
  light,
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];

const frame = (page: Page) => page.locator('[data-figma="skeleton-row"]');
const row = (page: Page) => frame(page).locator('[data-slot="skeleton-row"]');
const shape = (page: Page, name: string) => row(page).locator(`[data-shape="${name}"]`);

for (const theme of themes) {
  test(`[DSN-076] row and shapes match Figma in ${theme.mode}/${theme.accent}`, async ({
    page,
  }) => {
    await page.goto("/dev/components#skeleton-row");
    await expectMatchesFigma(row(page), skeletonRowFigma.root, theme);
    await expectMatchesFigma(
      row(page).locator('[data-slot="skeleton-lines"]'),
      skeletonRowFigma.lines,
      theme,
    );
    await expectMatchesFigma(shape(page, "thumb"), skeletonRowFigma.thumb, theme);
    await expectMatchesFigma(shape(page, "line-1"), skeletonRowFigma.line1, theme);
    await expectMatchesFigma(shape(page, "line-2"), skeletonRowFigma.line2, theme);
    await expectMatchesFigma(shape(page, "badge"), skeletonRowFigma.badge, theme);
    await expectMatchesFigma(shape(page, "meta"), skeletonRowFigma.meta, theme);
  });
}

test("[DSN-075] the row matches the Figma baseline", async ({ page }) => {
  await page.goto("/dev/components#skeleton-row");
  await applyTheme(page, light);
  await expectScreenshotMatchesFigma(frame(page), "skeleton-row");
});

test("[DSN-076] the shapes sit where Figma puts them inside the 760x64 row", async ({ page }) => {
  await page.goto("/dev/components#skeleton-row");
  const origin = (await row(page).boundingBox())!;
  // Figma 87:921 child positions (x, y) relative to the row.
  const expected: Record<string, [number, number]> = {
    thumb: [16, 14],
    "line-1": [80, 17],
    "line-2": [80, 37],
    badge: [592, 22],
    meta: [680, 26],
  };
  for (const [name, [x, y]] of Object.entries(expected)) {
    const box = (await shape(page, name).boundingBox())!;
    expect([box.x - origin.x, box.y - origin.y], name).toEqual([x, y]);
  }
});

test("[DSN-077] the row is decorative and does not animate, also with reduced motion off", async ({
  page,
}) => {
  await page.goto("/dev/components#skeleton-row");
  await expect(row(page)).toHaveAttribute("aria-hidden", "true");
  const animated = await row(page).evaluate((el) =>
    [el, ...el.querySelectorAll("*")].some((n) => getComputedStyle(n).animationName !== "none"),
  );
  expect(animated).toBe(false);
});
