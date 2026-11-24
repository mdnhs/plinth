import { expect, test, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import { dialogFigma, dialogLayout } from "../../src/shared/ui/dialog/dialog.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const dark: E2eTheme = { mode: "dark", accent: "green" };
const themes: E2eTheme[] = [light, dark, { mode: "light", accent: "violet" }];

const frame = (page: Page) => page.locator('[data-figma="dialog"]');
const content = (page: Page) => frame(page).locator('[data-slot="dialog-content"]');
const slot = (page: Page, name: string) => content(page).locator(`[data-slot="dialog-${name}"]`);
const button = (page: Page, variant: string) =>
  slot(page, "footer").locator(`[data-variant="${variant}"]`);
const trigger = (page: Page) => page.getByRole("button", { name: "Delete message…" });
const modal = (page: Page) =>
  page
    .getByRole("dialog", { name: "Delete this message?" })
    .and(page.locator("body > [data-slot=dialog-content]"));

for (const theme of themes) {
  test(`[DSN-070] dialog matches Figma in ${theme.mode}/${theme.accent}`, async ({ page }) => {
    await page.goto("/dev/components#dialog");
    await expectMatchesFigma(content(page), dialogFigma.content, theme);
    await expectMatchesFigma(slot(page, "header"), dialogFigma.header, theme);
    await expectMatchesFigma(slot(page, "icon"), dialogFigma.icon, theme);
    await expectMatchesFigma(slot(page, "text"), dialogFigma.text, theme);
    await expectMatchesFigma(slot(page, "title"), dialogFigma.title, theme);
    await expectMatchesFigma(slot(page, "description"), dialogFigma.description, theme);
    await expectMatchesFigma(slot(page, "footer"), dialogFigma.footer, theme);
    await expectMatchesFigma(button(page, "outline"), dialogFigma.cancel, theme);
    await expectMatchesFigma(button(page, "destructive"), dialogFigma.confirm, theme);
  });
}

test("[DSN-069] the dialog matches the Figma baseline outside its text", async ({ page }) => {
  await page.goto("/dev/components#dialog");
  await applyTheme(page, light);
  // Figma's Shadow/lg bleed renders about twice as dark as Chrome's identical box-shadow (as for Toast /
  // Copied, docs/figma-issues.md): only the dialog box is compared; the shadow value is checked strictly.
  // The 20px delete-02 differs from Figma's (same path, scaled) in 22 anti-aliased pixels on its lid and
  // inner lines (default budget 8 + 4 = 12), so it gets iconBudget 15 (8 + 15 = 23); the icon's size,
  // colour and position are asserted strictly (DSN-070 and the positions test).
  await expectScreenshotMatchesFigma(frame(page), "dialog", {
    maskOutside: content(page),
    iconBudget: 15,
  });
});

test("[DSN-069] parts sit at the Figma positions; the icon is 20px", async ({ page }) => {
  await page.goto("/dev/components#dialog");
  const o = (await content(page).boundingBox())!;
  const at = async (name: string) => {
    const loc =
      name === "cancel"
        ? button(page, "outline")
        : name === "confirm"
          ? button(page, "destructive")
          : slot(page, name);
    const b = (await loc.boundingBox())!;
    return [b.x - o.x, b.y - o.y];
  };
  for (const [name, xy] of Object.entries(dialogLayout)) expect(await at(name), name).toEqual(xy);
  const icon = (await slot(page, "icon").locator("svg").boundingBox())!;
  expect([icon.x - o.x, icon.y - o.y, icon.width, icon.height]).toEqual([35, 35, 20, 20]);
});

test.describe("modal behaviour", () => {
  test("[DSN-071] the trigger opens a modal named by its title, with the scrim at overlay 45%", async ({
    page,
  }) => {
    await page.goto("/dev/components#dialog");
    await applyTheme(page, light);
    await trigger(page).click();
    await expect(modal(page)).toBeVisible();
    await expect(modal(page)).toHaveAccessibleDescription(
      "The message from Sample sender A will be permanently removed. This can’t be undone.",
    );
    const overlay = page.locator("body > [data-slot=dialog-overlay]");
    await expectMatchesFigma(overlay, dialogFigma.overlay, light);
    const vp = page.viewportSize()!;
    const b = (await overlay.boundingBox())!;
    expect([b.x, b.y, b.width, b.height]).toEqual([0, 0, vp.width, vp.height]);
    // Centred in the viewport, Figma width.
    const d = (await modal(page).boundingBox())!;
    expect([d.width, Math.round(d.x + d.width / 2), Math.round(d.y + d.height / 2)]).toEqual([
      440,
      vp.width / 2,
      vp.height / 2,
    ]);
  });

  test("[DSN-071] focus moves in and is trapped: Tab and Shift+Tab cycle Cancel and the confirm", async ({
    page,
  }) => {
    await page.goto("/dev/components#dialog");
    await trigger(page).click();
    const cancel = modal(page).getByRole("button", { name: "Cancel" });
    const confirm = modal(page).getByRole("button", { name: "Delete message" });
    await expect(cancel).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(confirm).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(cancel).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(confirm).toBeFocused();
    // The focused Cancel shows the project focus ring.
    await page.keyboard.press("Tab");
    expect(await cancel.evaluate((el) => getComputedStyle(el).boxShadow)).toMatch(
      /0px 0px 0px 3px$/,
    );
  });

  test("[DSN-071] Escape closes it and focus returns to the trigger", async ({ page }) => {
    await page.goto("/dev/components#dialog");
    await trigger(page).click();
    await expect(modal(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(modal(page)).toHaveCount(0);
    await expect(trigger(page)).toBeFocused();
  });

  test("[DSN-071] a click on the scrim or on Cancel closes it and returns focus", async ({
    page,
  }) => {
    await page.goto("/dev/components#dialog");
    await trigger(page).click();
    await page.mouse.click(5, 5);
    await expect(modal(page)).toHaveCount(0);
    await expect(trigger(page)).toBeFocused();
    await trigger(page).click();
    await modal(page).getByRole("button", { name: "Cancel" }).click();
    await expect(modal(page)).toHaveCount(0);
    await expect(trigger(page)).toBeFocused();
  });

  test("[DSN-071] page scroll is locked while open and released on close", async ({ page }) => {
    await page.goto("/dev/components#dialog");
    await trigger(page).click();
    await expect(modal(page)).toBeVisible();
    const before = await page.evaluate(() => window.scrollY);
    await page.mouse.move(5, 5);
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => window.scrollY)).toBe(before);
    expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).toBe("hidden");
    await page.keyboard.press("Escape");
    await expect(modal(page)).toHaveCount(0);
    await page.mouse.wheel(0, 600);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before);
  });

  test("[DSN-070] the portalled dialog takes the Dark theme", async ({ page }) => {
    await page.goto("/dev/components#dialog");
    await applyTheme(page, dark);
    await trigger(page).click();
    await expectMatchesFigma(modal(page), dialogFigma.content, dark);
    await expectMatchesFigma(
      modal(page).locator('[data-slot="dialog-title"]'),
      dialogFigma.title,
      dark,
    );
  });
});
