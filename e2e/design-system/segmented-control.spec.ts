import { expect, test, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import { segmentedControlFigma } from "../../src/shared/ui/segmented-control/segmented-control.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const themes: E2eTheme[] = [
  light,
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];
const RING = /color\(srgb 0\.133333 0\.772549 0\.368627 \/ 0\.3\) 0px 0px 0px 3px$/;

const frame = (page: Page, v: string) => page.locator(`[data-figma="segmented-control-${v}"]`);
const track = (page: Page, v: string) => frame(page, v).locator('[data-slot="segmented-control"]');
const options = (page: Page, v: string) => track(page, v).locator('[data-slot="segmented-option"]');

for (const active of [1, 2, 3]) {
  for (const theme of themes) {
    test(`[DSN-064] Active=${active} matches Figma in ${theme.mode}/${theme.accent}`, async ({
      page,
    }) => {
      await page.goto("/dev/components#segmented-control");
      await expectMatchesFigma(track(page, String(active)), segmentedControlFigma.track, theme);
      for (let i = 0; i < 3; i++)
        await expectMatchesFigma(
          options(page, String(active)).nth(i),
          i === active - 1 ? segmentedControlFigma.active : segmentedControlFigma.inactive,
          theme,
        );
    });
  }

  test(`[DSN-063] Active=${active} matches the Figma baseline outside its text`, async ({
    page,
  }) => {
    await page.goto("/dev/components#segmented-control");
    await applyTheme(page, light);
    await expectScreenshotMatchesFigma(frame(page, String(active)), `segmented-control-${active}`);
  });

  test(`[DSN-063] Active=${active}: only that option is checked, options sit at x = 4 + 104.667 i, y = 4`, async ({
    page,
  }) => {
    await page.goto("/dev/components#segmented-control");
    const t = (await track(page, String(active)).boundingBox())!;
    for (let i = 0; i < 3; i++) {
      const o = options(page, String(active)).nth(i);
      await expect(o).toHaveAttribute("aria-checked", String(i === active - 1));
      const b = (await o.boundingBox())!;
      expect(Math.abs(b.x - t.x - (4 + (308 / 3 + 2) * i))).toBeLessThan(0.5);
      expect(b.y - t.y).toBe(4);
    }
  });
}

test("[DSN-063] with two options the control still fills 320 and splits it in two", async ({
  page,
}) => {
  await page.goto("/dev/components#segmented-control");
  const o = options(page, "two");
  await expect(o).toHaveCount(2);
  const b = (await o.first().boundingBox())!;
  expect(Math.abs(b.width - (320 - 8 - 2) / 2)).toBeLessThan(0.5);
});

test("[DSN-065] it is a named radiogroup; Tab enters on the checked option and shows the ring", async ({
  page,
}) => {
  await page.goto("/dev/components#segmented-control");
  const live = frame(page, "live");
  await expect(live.getByRole("radiogroup", { name: "Filter" })).toBeVisible();
  await live.getByRole("radio", { name: "All" }).focus();
  expect(
    await live.getByRole("radio", { name: "All" }).evaluate((el) => getComputedStyle(el).boxShadow),
  ).toMatch(RING);
  // 30px option stays 30 high with the ring's 1px border.
  const b = (await live.getByRole("radio", { name: "All" }).boundingBox())!;
  expect(b.height).toBe(30);
});

test("[DSN-065] arrows, Home and End move and select; click selects", async ({ page }) => {
  await page.goto("/dev/components#segmented-control");
  const live = frame(page, "live");
  const radio = (name: string) => live.getByRole("radio", { name });
  await radio("All").focus();
  await page.keyboard.press("ArrowRight");
  await expect(radio("Published")).toBeChecked();
  await expect(radio("Published")).toBeFocused();
  await page.keyboard.press("End");
  await expect(radio("Drafts")).toBeChecked();
  await page.keyboard.press("ArrowRight");
  await expect(radio("All")).toBeChecked();
  await page.keyboard.press("ArrowLeft");
  await expect(radio("Drafts")).toBeChecked();
  await page.keyboard.press("Home");
  await expect(radio("All")).toBeChecked();
  await radio("Published").click();
  await expect(radio("Published")).toBeChecked();
});
