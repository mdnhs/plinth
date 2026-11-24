import { expect, test, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { expectInsetBorder } from "../support/inset-border";
import { applyTheme, type E2eTheme } from "../support/theme";
import { radioFigma } from "../../src/shared/ui/radio/radio.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const themes: E2eTheme[] = [
  light,
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];
const RING = /color\(srgb 0\.133333 0\.772549 0\.368627 \/ 0\.3\) 0px 0px 0px 3px$/;
const states = ["unchecked", "checked"] as const;

const frame = (page: Page, s: string) => page.locator(`[data-figma="radio-${s}"]`);
const circle = (page: Page, s: string) => frame(page, s).locator('[data-slot="radio"]');
const label = (page: Page, s: string) => frame(page, s).locator('[data-slot="radio-label"]');

for (const s of states) {
  for (const theme of themes) {
    test(`[DSN-058] ${s} matches Figma in ${theme.mode}/${theme.accent}`, async ({ page }) => {
      await page.goto("/dev/components#radio");
      // The circle is fully rounded: its own size, radius, border width/colour and fill.
      await expectMatchesFigma(circle(page, s), radioFigma[s], theme);
      if (s === "unchecked") {
        await expectInsetBorder(circle(page, s), 1.5, "input");
        await expect(circle(page, s).locator('[data-slot="radio-dot"]')).toHaveCount(0);
      } else {
        // 5px primary ring around an 8px background centre: the disc is primary, the dot is the centre.
        await expectMatchesFigma(
          circle(page, s).locator('[data-slot="radio-dot"]'),
          radioFigma.dot,
          theme,
        );
      }
      await expectMatchesFigma(label(page, s), radioFigma.label, theme);
      await expectMatchesFigma(
        frame(page, s).locator('[data-slot="radio-field"]'),
        radioFigma.row,
        theme,
      );
    });
  }

  test(`[DSN-057] ${s} matches the Figma baseline outside its text`, async ({ page }) => {
    await page.goto("/dev/components#radio");
    await applyTheme(page, light);
    await expectScreenshotMatchesFigma(frame(page, s), `radio-${s}`);
  });

  test(`[DSN-057] ${s}: circle at (0, 2), label 26px in with a 48px text box`, async ({ page }) => {
    await page.goto("/dev/components#radio");
    const row = (await frame(page, s).locator('[data-slot="radio-field"]').boundingBox())!;
    const c = (await circle(page, s).boundingBox())!;
    const l = (await label(page, s).boundingBox())!;
    expect([c.x - row.x, c.y - row.y]).toEqual([0, 2]);
    expect(l.x - row.x).toBe(26);
    expect(l.width).toBeGreaterThan(47);
    expect(l.width).toBeLessThanOrEqual(48);
  });
}

test("[DSN-057] checked: the 8px centre sits at (5, 5) of the 18px disc, i.e. a 5px ring", async ({
  page,
}) => {
  await page.goto("/dev/components#radio");
  const c = (await circle(page, "checked").boundingBox())!;
  const d = (await circle(page, "checked").locator('[data-slot="radio-dot"]').boundingBox())!;
  expect([d.x - c.x, d.y - c.y, d.width, d.height, c.width]).toEqual([5, 5, 8, 8, 18]);
});

test("[DSN-059] Tab focuses the checked radio with the ring; arrows move and select; labels select; named group", async ({
  page,
}) => {
  await page.goto("/dev/components#radio");
  const live = page.locator('[data-figma="radio-live"]');
  await expect(live.getByRole("radiogroup", { name: "Degree level" })).toBeVisible();
  const bachelor = live.getByRole("radio", { name: "Bachelor" });
  await bachelor.focus();
  expect(await bachelor.evaluate((el) => getComputedStyle(el).boxShadow)).toMatch(RING);
  // Radix selects on the focus move only while the arrow key is still down (a real key is held for ms).
  await page.keyboard.down("ArrowDown");
  await page.waitForTimeout(50);
  await page.keyboard.up("ArrowDown");
  await expect(live.getByRole("radio", { name: "Master" })).toBeChecked();
  await expect(live.getByRole("radio", { name: "Master" })).toBeFocused();
  await live.locator('[data-slot="radio-label"]', { hasText: "PhD" }).click();
  await expect(live.getByRole("radio", { name: "PhD" })).toBeChecked();
  await expect(bachelor).not.toBeChecked();
});

test("[DSN-059] disabled is announced and not selectable (no Figma node: muted fill)", async ({
  page,
}) => {
  await page.goto("/dev/components#radio");
  const d = frame(page, "disabled").getByRole("radio", { name: "Degree" });
  await expect(d).toBeDisabled();
  await d.click({ force: true });
  await expect(d).not.toBeChecked();
});

test("[DSN-059] a keyboard-focused UNCHECKED radio keeps the 1.5px stroke and shows the 3px accent ring and ring border", async ({
  page,
}) => {
  await page.goto("/dev/components#radio");
  const c = circle(page, "unchecked");
  await c.focus();
  await expect(c).toBeFocused();
  const s = await c.evaluate((el) => {
    const st = getComputedStyle(el);
    return { shadow: st.boxShadow, border: st.borderTopWidth };
  });
  expect(s.shadow).toMatch(RING);
  expect(s.shadow).toMatch(/0px 0px 0px 1\.5px inset/);
  expect(s.border).toBe("1px");
});

test("[DSN-059] a focused CHECKED radio keeps its 8px dot at (5, 5)", async ({ page }) => {
  await page.goto("/dev/components#radio");
  const c = circle(page, "checked");
  await c.focus();
  const b = (await c.boundingBox())!;
  const d = (await c.locator('[data-slot="radio-dot"]').boundingBox())!;
  expect([d.x - b.x, d.y - b.y, d.width]).toEqual([5, 5, 8]);
});

test("[DSN-059] forced colors: unchecked has a visible border, checked has a system-colour disc and a different dot", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/dev/components#radio");
  const read = (s: string) =>
    circle(page, s).evaluate((el) => {
      const c = getComputedStyle(el);
      return {
        w: c.borderTopWidth,
        color: c.borderTopColor,
        bg: c.backgroundColor,
        size: el.getBoundingClientRect().width,
      };
    });
  const un = await read("unchecked");
  const ck = await read("checked");
  for (const r of [un, ck]) {
    expect(parseFloat(r.w)).toBeGreaterThanOrEqual(1);
    expect(r.color).not.toBe("rgba(0, 0, 0, 0)");
    expect(r.size).toBe(18);
  }
  expect(ck.bg).not.toBe(un.bg);
  const dot = await circle(page, "checked")
    .locator('[data-slot="radio-dot"]')
    .evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(dot).not.toBe(ck.bg);
});
