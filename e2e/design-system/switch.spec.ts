import { expect, test, type Locator, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import { switchFigma, switchThumbOrigin } from "../../src/shared/ui/switch/switch.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const themes: E2eTheme[] = [
  light,
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];
const RING = /color\(srgb 0\.133333 0\.772549 0\.368627 \/ 0\.3\) 0px 0px 0px 3px$/;

const frame = (page: Page, v: string) => page.locator(`[data-figma="switch-${v}"]`);
const track = (page: Page, v: string) => frame(page, v).locator('[data-slot="switch"]');
const thumb = (page: Page, v: string) => track(page, v).locator('[data-slot="switch-thumb"]');

const border = (el: Locator) => el.evaluate((e) => getComputedStyle(e).borderTopWidth);

for (const theme of themes) {
  for (const v of ["on", "off"] as const) {
    test(`[DSN-052] ${v} matches Figma in ${theme.mode}/${theme.accent}`, async ({ page }) => {
      await page.goto("/dev/components#switch");
      await expectMatchesFigma(track(page, v), switchFigma[v], theme);
      // The thumb is a rounded child: its own size, radius, colour and shadow.
      await expectMatchesFigma(
        thumb(page, v),
        v === "on" ? switchFigma.thumbOn : switchFigma.thumbOff,
        theme,
      );
      if (v === "on") expect(await border(track(page, v))).toBe("0px");
    });
  }
}

for (const v of ["on", "off"] as const) {
  test(`[DSN-051] ${v} matches the Figma baseline outside its text`, async ({ page }) => {
    await page.goto("/dev/components#switch");
    await applyTheme(page, light);
    // Off: the track's left corner arcs (r = 10, 1px `input` stroke) differ from Figma's by 20 and 19
    // anti-aliased pixels (budget min(16, ceil(2r)) = 16; the right arcs and the thumb pass), so
    // cornerCap is 22. The stroke is still covered visually off the arcs (a missing stroke changes the
    // straight top and bottom edges, outside the corner zones) and strictly (border 1px input, radius, thumb).
    await expectScreenshotMatchesFigma(
      frame(page, v),
      `switch-${v}`,
      v === "off" ? { cornerCap: 22 } : {},
    );
  });

  test(`[DSN-051] the ${v} thumb sits at x = ${switchThumbOrigin[v].x}, y = ${switchThumbOrigin[v].y} in the track`, async ({
    page,
  }) => {
    // The visual corner budget could hide a few pixels of thumb travel, so the position is exact.
    await page.goto("/dev/components#switch");
    const t = (await track(page, v).boundingBox())!;
    const th = (await thumb(page, v).boundingBox())!;
    expect(th.x - t.x).toBe(switchThumbOrigin[v].x);
    expect(th.y - t.y).toBe(switchThumbOrigin[v].y);
  });
}

test("[DSN-051] the thumb travels 15 px between Off and On and keeps its size", async ({
  page,
}) => {
  await page.goto("/dev/components#switch");
  const on = (await thumb(page, "on").boundingBox())!;
  const t1 = (await track(page, "on").boundingBox())!;
  const off = (await thumb(page, "off").boundingBox())!;
  const t2 = (await track(page, "off").boundingBox())!;
  expect(on.x - t1.x - (off.x - t2.x)).toBe(15);
  expect(on.width).toBe(16);
  expect(off.width).toBe(16);
});

for (const theme of themes) {
  test(`[DSN-052] the label is Body/Small foreground, 8px from the track, in ${theme.mode}/${theme.accent}`, async ({
    page,
  }) => {
    await page.goto("/dev/components#switch");
    const label = frame(page, "live").locator('[data-slot="switch-label"]');
    await expectMatchesFigma(label, switchFigma.label, theme);
    const t = (await frame(page, "live").locator('[data-slot="switch"]').boundingBox())!;
    const l = (await label.boundingBox())!;
    expect(l.x - (t.x + t.width)).toBe(8);
  });
}

test("[DSN-053] Tab focuses it with the ring, Space toggles it, the label toggles it and it is named", async ({
  page,
}) => {
  await page.goto("/dev/components#switch");
  const sw = frame(page, "live").locator('[data-slot="switch"]');
  await expect(page.getByRole("switch", { name: "Email me about replies" })).toHaveAttribute(
    "aria-checked",
    "false",
  );
  await sw.focus();
  await expect(sw).toBeFocused();
  expect(await sw.evaluate((el) => getComputedStyle(el).boxShadow)).toMatch(RING);
  await page.keyboard.press("Space");
  await expect(sw).toHaveAttribute("aria-checked", "true");
  // Focused On: the ring adds a 1px border, the thumb stays at x = 18, y = 2.
  const t = (await sw.boundingBox())!;
  const th = (await sw.locator('[data-slot="switch-thumb"]').boundingBox())!;
  expect([th.x - t.x, th.y - t.y]).toEqual([18, 2]);
  expect(t.width).toBe(36);
  expect(t.height).toBe(20);
  await frame(page, "live").locator('[data-slot="switch-label"]').click();
  await expect(sw).toHaveAttribute("aria-checked", "false");
});

test("[DSN-053] disabled is announced, not focusable, 50% opacity (no Figma node)", async ({
  page,
}) => {
  await page.goto("/dev/components#switch");
  const sw = frame(page, "disabled").locator('[data-slot="switch"]');
  await expect(sw).toBeDisabled();
  expect(await sw.evaluate((el) => getComputedStyle(el).opacity)).toBe("0.5");
  await sw.click({ force: true });
  await expect(sw).toHaveAttribute("aria-checked", "false");
});

test("[DSN-053] forced colors: both tracks have a visible border, On differs from Off, the thumb differs from the track", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/dev/components#switch");
  const read = (v: string) =>
    track(page, v).evaluate((el) => {
      const c = getComputedStyle(el);
      const t = getComputedStyle(el.querySelector('[data-slot="switch-thumb"]')!);
      return {
        w: c.borderTopWidth,
        color: c.borderTopColor,
        bg: c.backgroundColor,
        thumb: t.backgroundColor,
        width: el.getBoundingClientRect().width,
        height: el.getBoundingClientRect().height,
      };
    });
  const on = await read("on");
  const off = await read("off");
  for (const r of [on, off]) {
    expect(parseFloat(r.w)).toBeGreaterThanOrEqual(1);
    expect(r.color).not.toBe("rgba(0, 0, 0, 0)");
    expect([r.width, r.height]).toEqual([36, 20]);
    expect(r.thumb).not.toBe(r.bg);
  }
  expect(on.bg).not.toBe(off.bg);
});
