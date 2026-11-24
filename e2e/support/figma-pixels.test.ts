import { PNG } from "pngjs";
import { describe, expect, it } from "vitest";
import {
  BASE_BUDGET,
  compareOutsideText,
  cornerBudget,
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

  it("[DSN-010] corner zones have their own budget of 2 x radius", () => {
    const corner = { x: 0, y: 0, width: 8, height: 8, radius: 8 };
    const speck = (n: number): [number, number, number, number, Rgb] => [0, 0, n, 1, ink];
    const ok = compareOutsideText(png(30, 30, white, [speck(8)]), png(30, 30, white), {
      ...none,
      corners: [corner],
    });
    expect(ok.corners[0]).toMatchObject({ pixels: 8, budget: cornerBudget(8) });
    expect(ok.otherPixels).toBe(0);
    expect(ok.pass).toBe(true);
    const tooMany = png(30, 30, white, [[0, 0, 8, 3, ink]]);
    expect(
      compareOutsideText(tooMany, png(30, 30, white), { ...none, corners: [corner] }).pass,
    ).toBe(false);
  });

  it("[DSN-010] toPixelRects pads, scales, rounds outward and clips", () => {
    expect(toPixelRects([{ x: 2.4, y: 0.5, width: 10, height: 5 }], 2, 1, 20, 12)).toEqual([
      { x: 2, y: 0, width: 18, height: 12 },
    ]);
  });
});
