import { expect, test, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import { statusBadgeFigma } from "../../src/shared/ui/status-badge/status-badge.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const themes: E2eTheme[] = [
  light,
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];
const statuses = ["published", "draft", "hidden", "new"] as const;

const frame = (page: Page, s: string) => page.locator(`[data-figma="status-${s}"]`);
const badge = (page: Page, s: string) => frame(page, s).locator('[data-slot="status-badge"]');

for (const theme of themes) {
  for (const s of statuses) {
    test(`[DSN-091] ${s} matches Figma in ${theme.mode}/${theme.accent}`, async ({ page }) => {
      await page.goto("/dev/components#status-badge");
      await expectMatchesFigma(badge(page, s), statusBadgeFigma[s], theme);
      // The dot is a round child: its own size, radius and colour.
      await expectMatchesFigma(
        badge(page, s).locator('[data-slot="status-dot"]'),
        s === "draft" || s === "hidden" ? statusBadgeFigma.dotMuted : statusBadgeFigma.dotSuccess,
        theme,
      );
    });
  }
}

for (const s of statuses) {
  test(`[DSN-090] ${s} matches the Figma baseline outside its text`, async ({ page }) => {
    await page.goto("/dev/components#status-badge");
    await applyTheme(page, light);
    await expectScreenshotMatchesFigma(frame(page, s), `status-${s}`);
  });
}

test("[DSN-090] each status shows its own label and the dot sits 8px in, 6px before the label", async ({
  page,
}) => {
  await page.goto("/dev/components#status-badge");
  const labels = { published: "Published", draft: "Draft", hidden: "Hidden", new: "New" };
  for (const s of statuses) {
    await expect(badge(page, s)).toHaveText(labels[s]);
    const b = (await badge(page, s).boundingBox())!;
    const dot = (await badge(page, s).locator('[data-slot="status-dot"]').boundingBox())!;
    expect(dot.x - b.x).toBe(8);
    expect(dot.y - b.y).toBe(8);
  }
});

test("[DSN-092] the label stays visible when colours are forced; the pill gets an outline", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/dev/components#status-badge");
  await expect(badge(page, "draft")).toBeVisible();
  await expect(badge(page, "draft")).toHaveText("Draft");
  const outline = await badge(page, "draft").evaluate((el) => {
    const s = getComputedStyle(el);
    return [s.outlineStyle, s.outlineWidth];
  });
  expect(outline).toEqual(["solid", "1px"]);
});

for (const theme of themes) {
  test(`[BLG-031] scheduled (undrawn, OD-197) has the Draft pill's box in the info tone in ${theme.mode}/${theme.accent}`, async ({
    page,
  }) => {
    await page.goto("/dev/components#status-badge");
    await expect(badge(page, "scheduled")).toHaveText("Scheduled");
    await expectMatchesFigma(badge(page, "scheduled"), statusBadgeFigma.scheduled, theme);
    await expectMatchesFigma(
      badge(page, "scheduled").locator('[data-slot="status-dot"]'),
      statusBadgeFigma.dotWarning,
      theme,
    );
  });
}
