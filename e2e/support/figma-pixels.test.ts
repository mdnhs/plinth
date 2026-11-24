import { PNG } from "pngjs";
import { describe, expect, it } from "vitest";
import {
  BASE_BUDGET,
  compareOutsideText,
  cornerBudget,
  onArcBand,
  otherBudget,
  toPixelRects,
  type Regions,
} from "./figma-pixels";

type Rgb = [number, number, number];

/** A w x h image filled with `bg`, then each [x, y, w, h, colour] rect painted. */
function png(w: number, h: number, bg: Rgb, rects: [number, number, number, number, Rgb][] = []) {
  const img = new PNG({ width: w, height: h });
  const paint = (x0: number, y0: number, rw: number, rh: number, c: Rgb) => {
    for (let y = y0; y < y0 + rh; y++)
      for (let x = x0; x < x0 + rw; x++) img.data.set([...c, 255], (y * w + x) * 4);
  };
  paint(0, 0, w, h, bg);
  for (const r of rects) paint(...r);
  return PNG.sync.write(img);
}

const white: Rgb = [255, 255, 255];
const border: Rgb = [138, 138, 148];
const ink: Rgb = [9, 9, 11];
const none: Regions = { text: [], corners: [], icons: 0 };

/** A 60x30 box with a 1px border. */
const box = (b: Rgb = border, extra: [number, number, number, number, Rgb][] = []) =>
  png(60, 30, white, [
    [0, 0, 60, 1, b],
    [0, 29, 60, 1, b],
    [0, 0, 1, 30, b],
    [59, 0, 1, 30, b],
    ...extra,
  ]);

describe("compareOutsideText (visual layer)", () => {
  it("[DSN-010] identical images pass with zero differing pixels", () => {
    const r = compareOutsideText(box(), box(), none);
    expect(r).toMatchObject({ pass: true, diffPixels: 0, otherPixels: 0, diffBox: null });
  });

  it("[DSN-010] a different image size fails before any pixel is compared", () => {
    const r = compareOutsideText(png(60, 31, white), box(), none);
    expect(r.pass).toBe(false);
    expect(r.sizeMismatch).toBe("expected 60x30 (Figma), got 60x31");
  });

  it("[DSN-010] a missing 1px border fails and the diff box covers it", () => {
    const r = compareOutsideText(box(white), box(), none);
    expect(r.pass).toBe(false);
    expect(r.otherPixels).toBe(2 * 60 + 2 * 28);
    expect(r.diffBox).toEqual({ x: 0, y: 0, width: 60, height: 30 });
  });

  it("[DSN-010] one palette step (white -> zinc 50) is a difference at threshold 0.01", () => {
    const r = compareOutsideText(png(20, 20, [250, 250, 250]), png(20, 20, white), none);
    expect(r.otherPixels).toBe(400);
  });

  it("[DSN-010] differences inside masked text rects are ignored, outside they count", () => {
    const glyph: [number, number, number, number, Rgb] = [10, 10, 12, 8, ink];
    const shifted: [number, number, number, number, Rgb] = [11, 10, 12, 8, ink];
    const text = [{ x: 9, y: 9, width: 15, height: 10 }];
    expect(
      compareOutsideText(box(border, [shifted]), box(border, [glyph]), { ...none, text }).pass,
    ).toBe(true);
    expect(compareOutsideText(box(border, [shifted]), box(border, [glyph]), none).pass).toBe(false);
  });

  it("[DSN-010] the budget is counted, not an area ratio: 9 stray pixels fail on any size", () => {
    const stray: [number, number, number, number, Rgb] = [100, 100, 3, 3, ink];
    const big = compareOutsideText(png(400, 300, white, [stray]), png(400, 300, white), none);
    expect(big.otherPixels).toBe(9);
    expect(big.otherBudget).toBe(BASE_BUDGET);
    expect(big.pass).toBe(false);
    expect(otherBudget(2)).toBe(BASE_BUDGET + 8);
  });

  it("[DSN-010] only the corner arc band gets an allowance of min(16, ceil(2 r))", () => {
    const corner = { x: 0, y: 0, width: 8, height: 8, radius: 8, cx: 8, cy: 8 };
    expect([cornerBudget(4), cornerBudget(8), cornerBudget(16)]).toEqual([8, 16, 16]);
    // Band pixels of the top-left corner, then a pixel in the square but off the band.
    const band: [number, number][] = [];
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) if (onArcBand(corner, x, y)) band.push([x, y]);
    expect(onArcBand(corner, 0, 0)).toBe(false);
    expect(onArcBand(corner, 7, 7)).toBe(false);
    const paint = (pts: [number, number][]) =>
      png(
        30,
        30,
        white,
        pts.map(([x, y]) => [x, y, 1, 1, ink] as [number, number, number, number, Rgb]),
      );
    const ok = compareOutsideText(paint(band.slice(0, 16)), png(30, 30, white), {
      ...none,
      corners: [corner],
    });
    expect(ok.corners[0]).toMatchObject({ pixels: 16, budget: 16 });
    expect(ok.otherPixels).toBe(0);
    expect(ok.pass).toBe(true);
    const over = compareOutsideText(paint(band.slice(0, 17)), png(30, 30, white), {
      ...none,
      corners: [corner],
    });
    expect(over.pass).toBe(false);
    // Off the band, inside the square: counted against the base budget, not the corner.
    const offBand = compareOutsideText(paint([[7, 7]]), png(30, 30, white), {
      ...none,
      corners: [corner],
    });
    expect(offBand.otherPixels).toBe(1);
  });

  it("[DSN-010] cornerCap raises the per-corner allowance for large radii (default 16)", () => {
    const corner = { x: 0, y: 0, width: 14, height: 14, radius: 14, cx: 14, cy: 14 };
    const band: [number, number][] = [];
    for (let y = 0; y < 14; y++)
      for (let x = 0; x < 14; x++) if (onArcBand(corner, x, y)) band.push([x, y]);
    expect(band.length).toBeGreaterThan(20);
    const stray = png(
      40,
      40,
      white,
      band.slice(0, 20).map(([x, y]) => [x, y, 1, 1, ink] as [number, number, number, number, Rgb]),
    );
    const regions = { ...none, corners: [corner] };
    expect(compareOutsideText(stray, png(40, 40, white), regions).pass).toBe(false);
    const capped = compareOutsideText(stray, png(40, 40, white), { ...regions, cornerCap: 24 });
    expect(capped.corners[0]).toMatchObject({ pixels: 20, budget: 24 });
    expect(capped.pass).toBe(true);
  });

  it("[DSN-010] iconBudget replaces the per-icon allowance (default 4)", () => {
    expect(otherBudget(1)).toBe(BASE_BUDGET + 4);
    expect(otherBudget(1, 16)).toBe(BASE_BUDGET + 16);
    const stray = png(40, 40, white, [[5, 5, 4, 4, ink]]);
    expect(compareOutsideText(stray, png(40, 40, white), { ...none, icons: 1 }).pass).toBe(false);
    const r = compareOutsideText(stray, png(40, 40, white), { ...none, icons: 1, iconBudget: 16 });
    expect(r.otherBudget).toBe(BASE_BUDGET + 16);
    expect(r.pass).toBe(true);
  });

  it("[DSN-010] toPixelRects pads, scales, rounds outward and clips", () => {
    expect(toPixelRects([{ x: 2.4, y: 0.5, width: 10, height: 5 }], 2, 1, 20, 12)).toEqual([
      { x: 2, y: 0, width: 18, height: 12 },
    ]);
  });
});

describe("fully rounded elements (corner arcs only absorb anti-aliasing)", () => {
  const S = 32;
  const R = S / 2;
  const ring: Rgb = [138, 138, 148];
  const fill: Rgb = [244, 244, 245];

  /**
   * A 32px circle (1px ring, filled inside, white outside) rendered with n x n supersampling, so two
   * different n give the small anti-aliasing differences two renderers produce. Optional glyph bar.
   */
  function circle(n: number, opts: { ring?: boolean; glyph?: boolean } = {}) {
    const img = new PNG({ width: S, height: S });
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const acc: [number, number, number] = [0, 0, 0];
        for (let sy = 0; sy < n; sy++)
          for (let sx = 0; sx < n; sx++) {
            const px = x + (sx + 0.5) / n;
            const py = y + (sy + 0.5) / n;
            const d = Math.hypot(px - R, py - R);
            let c: Rgb = d > R ? white : d > R - 1 && opts.ring !== false ? ring : fill;
            if (opts.glyph !== false && d <= R - 1 && px >= 10 && px < 22 && py >= 15 && py < 17)
              c = ink;
            acc[0] += c[0];
            acc[1] += c[1];
            acc[2] += c[2];
          }
        img.data.set([...acc.map((v) => Math.round(v / (n * n))), 255], (y * S + x) * 4);
      }
    return PNG.sync.write(img);
  }

  const corners = [
    { x: 0, y: 0, width: R, height: R, radius: R, cx: R, cy: R },
    { x: R, y: 0, width: R, height: R, radius: R, cx: R, cy: R },
    { x: R, y: R, width: R, height: R, radius: R, cx: R, cy: R },
    { x: 0, y: R, width: R, height: R, radius: R, cx: R, cy: R },
  ];
  const regions = { text: [], corners, icons: 0 };
  const figma = circle(4);

  it("[DSN-010] a correct circle with different anti-aliasing passes", () => {
    const r = compareOutsideText(circle(5), figma, regions);
    expect(r.pass, JSON.stringify(r.corners.map((c) => c.pixels))).toBe(true);
  });

  it("[DSN-010] a circle with its glyph removed fails (the centre is not a corner allowance)", () => {
    const r = compareOutsideText(circle(5, { glyph: false }), figma, regions);
    expect(r.pass).toBe(false);
    expect(r.otherPixels).toBeGreaterThan(r.otherBudget);
  });

  it("[DSN-010] a circle missing its 1px ring fails", () => {
    const r = compareOutsideText(circle(5, { ring: false }), figma, regions);
    expect(r.pass).toBe(false);
    expect(r.corners.some((c) => c.pixels > c.budget)).toBe(true);
  });
});
