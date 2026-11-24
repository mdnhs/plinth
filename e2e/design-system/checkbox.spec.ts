import { expect, test, type Locator, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { expectInsetBorder } from "../support/inset-border";
import { applyTheme, type E2eTheme } from "../support/theme";
import { checkboxFigma } from "../../src/shared/ui/checkbox/checkbox.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const themes: E2eTheme[] = [
  light,
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];
const RING = /color\(srgb 0\.133333 0\.772549 0\.368627 \/ 0\.3\) 0px 0px 0px 3px$/;
const states = ["unchecked", "checked", "indeterminate", "disabled"] as const;

const frame = (page: Page, s: string) => page.locator(`[data-figma="checkbox-${s}"]`);
const box = (page: Page, s: string) => frame(page, s).locator('[data-slot="checkbox"]');
const label = (page: Page, s: string) => frame(page, s).locator('[data-slot="checkbox-label"]');
const borderWidth = (el: Locator) => el.evaluate((e) => getComputedStyle(e).borderTopWidth);

for (const s of states) {
  for (const theme of themes) {
    test(`[DSN-055] ${s} matches Figma in ${theme.mode}/${theme.accent}`, async ({ page }) => {
      await page.goto("/dev/components#checkbox");
      await expectMatchesFigma(box(page, s), checkboxFigma[s], theme);
      // Figma's 1.5px `input` stroke (Unchecked, Disabled) is an inset shadow; Checked and Indeterminate have none.
      if (s === "unchecked" || s === "disabled")
        await expectInsetBorder(box(page, s), 1.5, "input");
      else {
        expect(await borderWidth(box(page, s))).toBe("0px");
        expect(await box(page, s).evaluate((el) => getComputedStyle(el).boxShadow)).toBe("none");
      }
      await expectMatchesFigma(
        label(page, s),
        s === "disabled" ? checkboxFigma.labelDisabled : checkboxFigma.label,
        theme,
      );
      await expectMatchesFigma(
        frame(page, s).locator('[data-slot="checkbox-field"]'),
        checkboxFigma.row,
        theme,
      );
      if (s === "checked")
        await expectMatchesFigma(box(page, s).locator("svg"), checkboxFigma.tick, theme);
      if (s === "indeterminate")
        await expectMatchesFigma(
          box(page, s).locator('[data-slot="checkbox-dash"]'),
          checkboxFigma.dash,
          theme,
        );
    });
  }

  test(`[DSN-054] ${s} matches the Figma baseline outside its text`, async ({ page }) => {
    await page.goto("/dev/components#checkbox");
    await applyTheme(page, light);
    await expectScreenshotMatchesFigma(frame(page, s), `checkbox-${s}`);
  });

  test(`[DSN-054] ${s}: box at (0, 2), label 26px in with a 116px text box, glyph geometry`, async ({
    page,
  }) => {
    await page.goto("/dev/components#checkbox");
    const row = (await frame(page, s).locator('[data-slot="checkbox-field"]').boundingBox())!;
    const b = (await box(page, s).boundingBox())!;
    const l = (await label(page, s).boundingBox())!;
    expect([b.x - row.x, b.y - row.y]).toEqual([0, 2]);
    expect(l.x - row.x).toBe(26);
    // Figma's label box is 116 (whole pixels); Chrome's is fractional (docs/figma-issues.md).
    expect(l.width).toBeGreaterThan(115);
    expect(l.width).toBeLessThanOrEqual(116);
    if (s === "checked") {
      const i = (await box(page, s).locator("svg").boundingBox())!;
      expect([i.x - b.x, i.y - b.y]).toEqual([2, 2]);
    }
    if (s === "indeterminate") {
      const d = (await box(page, s).locator('[data-slot="checkbox-dash"]').boundingBox())!;
      expect([d.x - b.x, d.y - b.y]).toEqual([5, 8]);
    }
  });
}

test("[DSN-054] Unchecked and Disabled have no glyph, Checked has the tick, Indeterminate only the dash", async ({
  page,
}) => {
  await page.goto("/dev/components#checkbox");
  await expect(box(page, "unchecked").locator("svg")).toHaveCount(0);
  await expect(box(page, "disabled").locator("svg")).toHaveCount(0);
  await expect(box(page, "checked").locator("svg")).toHaveCount(1);
  await expect(box(page, "checked").locator('[data-slot="checkbox-dash"]')).toHaveCount(0);
  await expect(box(page, "indeterminate").locator("svg")).toHaveCount(0);
  await expect(box(page, "indeterminate").locator('[data-slot="checkbox-dash"]')).toHaveCount(1);
});

test("[DSN-056] Tab focuses it with the ring, Space cycles indeterminate -> checked -> unchecked, aria-checked follows", async ({
  page,
}) => {
  await page.goto("/dev/components#checkbox");
  const live = page.locator('[data-figma="checkbox-live"]').locator('[data-slot="checkbox"]');
  await expect(page.getByRole("checkbox", { name: "Select all" })).toHaveAttribute(
    "aria-checked",
    "mixed",
  );
  await live.focus();
  await expect(live).toBeFocused();
  expect(await live.evaluate((el) => getComputedStyle(el).boxShadow)).toMatch(RING);
  await page.keyboard.press("Space");
  await expect(live).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Space");
  await expect(live).toHaveAttribute("aria-checked", "false");
  await page.locator('[data-figma="checkbox-live"] [data-slot="checkbox-label"]').click();
  await expect(live).toHaveAttribute("aria-checked", "true");
});

test("[DSN-056] disabled is announced and not focusable; a disabled checked box keeps its fill at 50%", async ({
  page,
}) => {
  await page.goto("/dev/components#checkbox");
  await expect(box(page, "disabled")).toBeDisabled();
  expect(await box(page, "disabled").evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  const dc = page.locator('[data-figma="checkbox-disabled-checked"] [data-slot="checkbox"]');
  await expect(dc).toBeDisabled();
  expect(await dc.evaluate((el) => getComputedStyle(el).opacity)).toBe("0.5");
});

test("[DSN-056] a keyboard-focused UNCHECKED checkbox keeps the 1.5px stroke and shows the 3px accent ring and ring border", async ({
  page,
}) => {
  await page.goto("/dev/components#checkbox");
  const b = box(page, "unchecked");
  await b.focus();
  await expect(b).toBeFocused();
  const s = await b.evaluate((el) => {
    const c = getComputedStyle(el);
    return { shadow: c.boxShadow, border: c.borderTopWidth, borderColor: c.borderTopColor };
  });
  expect(s.shadow).toMatch(RING);
  expect(s.shadow).toMatch(/0px 0px 0px 1\.5px inset/);
  expect(s.border).toBe("1px");
  const ring = await page.evaluate(() => {
    const p = document.createElement("div");
    p.style.color = "var(--ring)";
    document.body.append(p);
    const c = getComputedStyle(p).color;
    p.remove();
    return c;
  });
  expect(s.borderColor).toBe(ring);
});

test("[DSN-056] forced colors: the boxes keep visible system-colour borders and checked differs from unchecked", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/dev/components#checkbox");
  const read = (s: string) =>
    box(page, s).evaluate((el) => {
      const c = getComputedStyle(el);
      return {
        w: c.borderTopWidth,
        color: c.borderTopColor,
        bg: c.backgroundColor,
        box: el.getBoundingClientRect().width,
      };
    });
  const un = await read("unchecked");
  const ck = await read("checked");
  const ind = await read("indeterminate");
  for (const r of [un, ck, ind]) {
    expect(parseFloat(r.w)).toBeGreaterThanOrEqual(1);
    expect(r.color).not.toBe("rgba(0, 0, 0, 0)");
    expect(r.box).toBe(18);
  }
  // Checked and Indeterminate are filled with a system colour; Unchecked is not (different background).
  expect(ck.bg).not.toBe(un.bg);
  expect(ind.bg).not.toBe(un.bg);
  // The tick and the dash are drawn in a system colour that differs from the fill.
  const tick = await box(page, "checked")
    .locator("svg")
    .evaluate((el) => getComputedStyle(el).color);
  expect(tick).not.toBe(ck.bg);
  const dash = await box(page, "indeterminate")
    .locator('[data-slot="checkbox-dash"]')
    .evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(dash).not.toBe(ind.bg);
});
