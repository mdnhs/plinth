import { expect, test } from "../support/gallery-test";

type Expected = { family: string; size: string; lh: string; weight: string; ls: string };

const B = "Bricolage Grotesque";
const M = "Manrope";
const G = "Geist Mono";
const px = (n: number) => `${n}px`;
// Computed line-height: "normal" stays "normal"; unitless ratios resolve to px.
const ratio = (size: number, r: number) => `${+(size * r).toFixed(3)}px`;

const table: Record<string, Expected> = {
  "display-404-desktop": {
    family: B,
    size: px(220),
    lh: ratio(220, 0.88),
    weight: "700",
    ls: "-4.4px",
  },
  "display-404-tablet": {
    family: B,
    size: px(200),
    lh: ratio(200, 0.88),
    weight: "700",
    ls: "-4px",
  },
  "display-404-mobile": {
    family: B,
    size: px(140),
    lh: ratio(140, 0.88),
    weight: "700",
    ls: "-2.8px",
  },
  "display-wordmark-desktop": {
    family: B,
    size: px(169),
    lh: ratio(169, 0.88),
    weight: "700",
    ls: "-3.38px",
  },
  "display-wordmark-tablet": {
    family: B,
    size: px(160),
    lh: ratio(160, 0.88),
    weight: "700",
    ls: "-3.2px",
  },
  "display-wordmark-mobile": {
    family: B,
    size: px(77),
    lh: ratio(77, 0.88),
    weight: "700",
    ls: "-1.54px",
  },
  "display-email-desktop": { family: B, size: px(58), lh: "normal", weight: "700", ls: "-1.74px" },
  "display-email-tablet": { family: B, size: px(44), lh: "normal", weight: "700", ls: "-1.32px" },
  "display-email-mobile": { family: B, size: px(26), lh: "normal", weight: "700", ls: "-0.78px" },
  "display-initials-l": { family: B, size: px(16), lh: px(16), weight: "700", ls: "0px" },
  "display-initials-m": { family: B, size: px(14), lh: px(14), weight: "700", ls: "0px" },
  "display-initials-s": { family: B, size: px(12), lh: px(12), weight: "700", ls: "0px" },
  "heading-h1": { family: B, size: px(40), lh: "normal", weight: "700", ls: "-0.8px" },
  "heading-h2": { family: B, size: px(30), lh: "normal", weight: "700", ls: "0px" },
  "heading-admin-page": { family: B, size: px(24), lh: "32px", weight: "600", ls: "-0.24px" },
  "heading-h3": { family: B, size: px(20), lh: "normal", weight: "600", ls: "0px" },
  "heading-h4": { family: B, size: px(16), lh: "normal", weight: "600", ls: "0px" },
  "body-large": { family: M, size: px(17), lh: "28px", weight: "400", ls: "0px" },
  "body-default": { family: M, size: px(15), lh: "24px", weight: "400", ls: "0px" },
  "body-small": { family: M, size: px(14), lh: "22px", weight: "400", ls: "0px" },
  "label-default": { family: M, size: px(15), lh: "normal", weight: "500", ls: "0px" },
  "label-strong": { family: M, size: px(14), lh: "normal", weight: "600", ls: "0px" },
  "label-nav": { family: M, size: px(14), lh: "20px", weight: "500", ls: "0px" },
  "label-small": { family: M, size: px(13), lh: "normal", weight: "500", ls: "0px" },
  "label-xsmall": { family: M, size: px(12), lh: "normal", weight: "500", ls: "0px" },
  "label-badge": { family: M, size: px(12), lh: "16px", weight: "700", ls: "0px" },
  "label-group": { family: M, size: px(11), lh: "16px", weight: "600", ls: "0.66px" },
  "label-badge-small": { family: M, size: px(11), lh: "14px", weight: "700", ls: "0px" },
  caption: { family: M, size: px(12), lh: "normal", weight: "500", ls: "0px" },
  "mono-input": { family: G, size: px(20), lh: "normal", weight: "400", ls: "0px" },
  "mono-input-mobile": { family: G, size: px(16), lh: "normal", weight: "400", ls: "0px" },
  "mono-small": { family: G, size: px(12), lh: "normal", weight: "400", ls: "0px" },
  "mono-small-strong": { family: G, size: px(12), lh: "normal", weight: "500", ls: "1.2px" },
  "mono-eyebrow": { family: G, size: px(11), lh: "normal", weight: "500", ls: "1.32px" },
  "mono-xsmall": { family: G, size: px(11), lh: "normal", weight: "400", ls: "0px" },
};

test.describe("[DSN-004] fonts and text styles", () => {
  test("every text style computes to the Figma values", async ({ page }) => {
    await page.goto("/dev/components#typography");
    await page.evaluate(() => document.fonts.ready);
    for (const [name, e] of Object.entries(table)) {
      const got = await page.locator(`[data-style="${name}"]`).evaluate((el) => {
        const s = getComputedStyle(el);
        return {
          family: s.fontFamily,
          size: s.fontSize,
          lh: s.lineHeight,
          weight: s.fontWeight,
          ls: s.letterSpacing,
        };
      });
      expect.soft(got.family, name).toContain(e.family);
      expect.soft(got.size, name).toBe(e.size);
      expect.soft(got.lh, name).toBe(e.lh);
      expect.soft(got.weight, name).toBe(e.weight);
      expect.soft(got.ls === "normal" ? "0px" : got.ls, name).toBe(e.ls);
    }
  });

  test("the three families are loaded", async ({ page }) => {
    await page.goto("/dev/components#typography");
    await page.evaluate(() => document.fonts.ready);
    const faces = await page.evaluate(() =>
      [...document.fonts].map((f) => ({ family: f.family, status: f.status })),
    );
    for (const [label, re] of [
      [B, /bricolage/i],
      [M, /manrope/i],
      [G, /geist.?mono/i],
    ] as const) {
      const real = faces.filter((f) => re.test(f.family) && !/fallback/i.test(f.family));
      expect(real.length, `${label} FontFace entries`).toBeGreaterThan(0);
      expect(
        real.some((f) => f.status === "loaded"),
        `${label} loaded: ${JSON.stringify(real)}`,
      ).toBe(true);
    }
  });

  test("Tailwind font utilities resolve to the loaded fonts", async ({ page }) => {
    await page.goto("/dev/components#typography");
    for (const [id, family] of [
      ["font-display", B],
      ["font-sans", M],
      ["font-mono", G],
    ] as const) {
      const got = await page
        .locator(`[data-probe="${id}"]`)
        .evaluate((el) => getComputedStyle(el).fontFamily);
      expect(got, id).toContain(family.split(" ")[0]);
    }
  });

  test("font loading causes no layout shift", async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __cls: number };
      w.__cls = 0;
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as unknown as {
          value: number;
          hadRecentInput: boolean;
        }[])
          if (!e.hadRecentInput) w.__cls += e.value;
      }).observe({ type: "layout-shift", buffered: true });
    });
    await page.goto("/dev/components#typography", { waitUntil: "load" });
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => document.fonts.ready);
    // Let any pending layout-shift entries be delivered before reading the total.
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
    );
    expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBe(0);
  });
});
