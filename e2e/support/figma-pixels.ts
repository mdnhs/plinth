// Pure pixel comparison behind expectScreenshotMatchesFigma (no browser; unit-tested with Vitest).
//
// Text regions are masked out of both images: Figma and Chrome rasterize glyphs differently, so text is
// verified by the strict layer instead (expectMatchesFigma: font family, size, line-height, weight,
// letter-spacing, colour, and the text box geometry). Everything else (fills, borders, radius, icons,
// shadows, spacing) must match with a small, feature-counted budget instead of an area ratio:
//   - outside rounded corners: BASE_BUDGET + ICON_BUDGET per icon (the stroke ends of an icon differ by
//     a few anti-aliased pixels between renderers);
//   - inside each rounded-corner zone (a radius x radius square): 2 x radius pixels (corner arcs are
//     anti-aliased differently; the radius value itself is checked by the strict layer).
// Calibrated on 2026-11-25, see docs/testing.md "Visual tolerance calibration".
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";

/** Rectangle in screenshot pixels. */
export type Rect = { x: number; y: number; width: number; height: number };
/** A rounded-corner zone in screenshot pixels with the corner radius (px). */
export type CornerZone = Rect & { radius: number };
export type Regions = { text: Rect[]; corners: CornerZone[]; icons: number };

/** Per-pixel YIQ threshold (pixelmatch). 0.01 still sees white -> zinc 50; 0.02 does not. */
export const PIXEL_THRESHOLD = 0.01;
export const BASE_BUDGET = 8;
export const ICON_BUDGET = 4;
export const cornerBudget = (radius: number) => 2 * Math.ceil(radius);
export const otherBudget = (icons: number) => BASE_BUDGET + ICON_BUDGET * icons;

export type PixelResult = {
  sizeMismatch?: string;
  /** Differing non-text pixels outside corner zones, and their budget. */
  otherPixels: number;
  otherBudget: number;
  /** Differing pixels per corner zone, with each zone's budget. */
  corners: { zone: CornerZone; pixels: number; budget: number }[];
  diffPixels: number;
  nonTextPixels: number;
  /** Bounding box of all differing non-text pixels, or null. */
  diffBox: Rect | null;
  /** Red = differing, yellow = anti-aliasing (not counted), blue = masked text, faded = equal. */
  diff: PNG;
  pass: boolean;
};

/** Pads each CSS-px rect, scales it to screenshot pixels, rounds outward and clips to the image. */
export function toPixelRects(rects: Rect[], scale: number, pad: number, w: number, h: number) {
  return rects
    .map((r) => {
      const x0 = Math.max(0, Math.floor((r.x - pad) * scale));
      const y0 = Math.max(0, Math.floor((r.y - pad) * scale));
      const x1 = Math.min(w, Math.ceil((r.x + r.width + pad) * scale));
      const y1 = Math.min(h, Math.ceil((r.y + r.height + pad) * scale));
      return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
    })
    .filter((r) => r.width > 0 && r.height > 0);
}

export function maskOf(rects: Rect[], w: number, h: number): Uint8Array {
  const mask = new Uint8Array(w * h);
  for (const r of rects)
    for (let y = r.y; y < r.y + r.height; y++) mask.fill(1, y * w + r.x, y * w + r.x + r.width);
  return mask;
}

const inside = (r: Rect, x: number, y: number) =>
  x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height;

/** Compares two PNGs outside the text rects. Image size must match exactly. */
export function compareOutsideText(
  actualPng: Buffer,
  expectedPng: Buffer,
  regions: Regions,
  threshold = PIXEL_THRESHOLD,
): PixelResult {
  const actual = PNG.sync.read(actualPng);
  const expected = PNG.sync.read(expectedPng);
  const { width: w, height: h } = expected;
  const base = {
    otherPixels: 0,
    otherBudget: otherBudget(regions.icons),
    corners: [] as PixelResult["corners"],
    diffPixels: 0,
    nonTextPixels: 0,
    diffBox: null,
  };
  if (actual.width !== w || actual.height !== h)
    return {
      ...base,
      sizeMismatch: `expected ${w}x${h} (Figma), got ${actual.width}x${actual.height}`,
      diff: new PNG({ width: 1, height: 1 }),
      pass: false,
    };

  const mask = maskOf(regions.text, w, h);
  // Masked pixels are made identical in both images so pixelmatch ignores them.
  const a = Buffer.from(actual.data);
  const e = Buffer.from(expected.data);
  for (let i = 0; i < mask.length; i++)
    if (mask[i]) for (let c = 0; c < 4; c++) a[i * 4 + c] = e[i * 4 + c] = c === 3 ? 255 : 0;
  const diff = new PNG({ width: w, height: h });
  // includeAA false: pixels pixelmatch classifies as anti-aliasing (drawn yellow) are not counted.
  pixelmatch(a, e, diff.data, w, h, { threshold, diffColor: [255, 0, 0], alpha: 0.2 });

  const corners = regions.corners.map((zone) => ({
    zone,
    pixels: 0,
    budget: cornerBudget(zone.radius),
  }));
  let otherPixels = 0;
  let diffPixels = 0;
  let box: { x0: number; y0: number; x1: number; y1: number } | null = null;
  for (let i = 0; i < w * h; i++) {
    if (mask[i]) {
      diff.data.set([80, 120, 255, 255], i * 4);
      continue;
    }
    const d = diff.data;
    if (!(d[i * 4] === 255 && d[i * 4 + 1] === 0 && d[i * 4 + 2] === 0)) continue;
    const x = i % w;
    const y = Math.floor(i / w);
    diffPixels++;
    const corner = corners.find((c) => inside(c.zone, x, y));
    if (corner) corner.pixels++;
    else otherPixels++;
    box = box
      ? {
          x0: Math.min(box.x0, x),
          y0: Math.min(box.y0, y),
          x1: Math.max(box.x1, x),
          y1: Math.max(box.y1, y),
        }
      : { x0: x, y0: y, x1: x, y1: y };
  }
  return {
    ...base,
    otherPixels,
    corners,
    diffPixels,
    nonTextPixels: w * h - mask.reduce((n, m) => n + m, 0),
    diffBox: box && {
      x: box.x0,
      y: box.y0,
      width: box.x1 - box.x0 + 1,
      height: box.y1 - box.y0 + 1,
    },
    diff,
    pass: otherPixels <= base.otherBudget && corners.every((c) => c.pixels <= c.budget),
  };
}
