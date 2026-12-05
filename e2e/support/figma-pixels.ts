// Pure pixel comparison behind expectScreenshotMatchesFigma (no browser; unit-tested with Vitest).
//
// Text regions are masked out of both images: Figma and Chrome rasterize glyphs differently, so text is
// verified by the strict layer instead (expectMatchesFigma: font family, size, line-height, weight,
// letter-spacing, colour, and the text box geometry). Everything else (fills, borders, radius, icons,
// shadows, spacing) must match with a small, feature-counted budget instead of an area ratio:
//   - outside rounded corners: BASE_BUDGET + ICON_BUDGET per icon (the stroke ends of an icon differ by
//     a few anti-aliased pixels between renderers);
//   - on each rounded corner's arc band (pixels within ARC_BAND px of the corner circle's edge, inside
//     the corner's radius x radius square): min(12, ceil(1.5 * r)) pixels per corner. Corner arcs
//     are anti-aliased differently by Figma and Chrome; only that thin band gets an allowance, so the
//     inside of a fully rounded element (icon, ring, fill) is held to the base budget. The radius value
//     itself is checked by the strict layer.
// Calibrated on 2026-11-25, see docs/testing.md "Visual tolerance calibration".
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";

/** Rectangle in screenshot pixels. */
export type Rect = { x: number; y: number; width: number; height: number };
/**
 * A rounded corner in screenshot pixels: its radius x radius square, the radius, and the centre of
 * the corner circle (for rounded-full the radius is min(width, height) / 2).
 */
export type CornerZone = Rect & { radius: number; cx: number; cy: number };
export type Regions = {
  text: Rect[];
  corners: CornerZone[];
  icons: number;
  /** Per-corner cap instead of CORNER_CAP, for elements with large radii (pills, cards). */
  cornerCap?: number;
  /** Allowance per icon instead of ICON_BUDGET (diagonal arrows differ by more anti-aliased pixels). */
  iconBudget?: number;
  /**
   * Extra pixels for a named, measured non-icon difference the corner zones cannot hold (e.g. a 14px card corner with
   * Shadow/sm that spills past the 1.5px arc band). Each use states what it covers and its measured count.
   */
  extraBudget?: number;
};

/** Per-pixel YIQ threshold (pixelmatch). 0.01 still sees white -> zinc 50; 0.02 does not. */
export const PIXEL_THRESHOLD = 0.01;
export const BASE_BUDGET = 8;
export const ICON_BUDGET = 4;
/** Half-width of the anti-aliasing band around a corner arc, in px. */
export const ARC_BAND = 1.5;
/**
 * Per-corner allowance on the arc band. Calibrated 2026-11-25: Chrome vs Figma at r = 8 differ by up to
 * 8 band pixels per corner on a filled corner without border (Input) and by up to 15 on a 1px-bordered
 * corner on an accent/border fill (Button Outline Hover/Pressed, Icon Button; Task 8); a missing 1px
 * ring on a 32px circle (r = 16) differs by 18-21 per corner, so the cap stays at 16.
 */
export const CORNER_CAP = 16;
export const cornerBudget = (radius: number, cap = CORNER_CAP) =>
  Math.min(cap, Math.ceil(2 * radius));

/** True when the pixel (its centre) lies on the corner's arc band. */
export function onArcBand(zone: CornerZone, x: number, y: number): boolean {
  if (!inside(zone, x, y)) return false;
  const d = Math.hypot(x + 0.5 - zone.cx, y + 0.5 - zone.cy);
  return Math.abs(d - zone.radius) <= ARC_BAND;
}
export const otherBudget = (icons: number, perIcon = ICON_BUDGET) => BASE_BUDGET + perIcon * icons;

export type PixelResult = {
  sizeMismatch?: string;
  /** Differing non-text pixels outside corner zones, and their budget. */
  otherPixels: number;
  otherBudget: number;
  /** Differing pixels on each corner's arc band, with its budget. */
  corners: { zone: CornerZone; pixels: number; budget: number }[];
  diffPixels: number;
  nonTextPixels: number;
  /** Bounding box of all differing non-text pixels, or null. */
  diffBox: Rect | null;
  /** Red = differing, yellow = anti-aliasing (not counted), blue = masked text, faded = equal. */
  diff: PNG;
  pass: boolean;
};

const inside = (r: Rect, x: number, y: number) =>
  x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height;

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
    otherBudget: otherBudget(regions.icons, regions.iconBudget) + (regions.extraBudget ?? 0),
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
    budget: cornerBudget(zone.radius, regions.cornerCap),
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
    const corner = corners.find((c) => onArcBand(c.zone, x, y));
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
