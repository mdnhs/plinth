import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test, type Locator } from "@playwright/test";
import { PNG } from "pngjs";
import {
  compareOutsideText,
  toPixelRects,
  type CornerZone,
  type PixelResult,
  type Rect,
} from "./figma-pixels";

const TEXT_PAD = 1;

/**
 * Moves an in-flow element (position static or relative) by less than a pixel so its box starts on
 * whole pixels; gallery text above it leaves fractional offsets, and a box at y = 543.34 is captured
 * one row taller than its Figma baseline. Absolute/fixed elements are left alone. Returns a function
 * that restores the element's inline styles.
 */
export async function snapToPixelGrid(locator: Locator): Promise<() => Promise<void>> {
  const saved = await locator.evaluate((el: HTMLElement) => {
    const before = { position: el.style.position, top: el.style.top, left: el.style.left };
    const position = getComputedStyle(el).position;
    if (position !== "static" && position !== "relative") return null;
    const r = el.getBoundingClientRect();
    const top = parseFloat(getComputedStyle(el).top) || 0;
    const left = parseFloat(getComputedStyle(el).left) || 0;
    el.style.position = "relative";
    el.style.top = `${top + Math.round(r.top) - r.top}px`;
    el.style.left = `${left + Math.round(r.left) - r.left}px`;
    return before;
  });
  return async () => {
    if (!saved) return;
    await locator.evaluate((el: HTMLElement, s) => {
      el.style.position = s.position;
      el.style.top = s.top;
      el.style.left = s.left;
    }, saved);
  };
}

/** Text boxes inside the element, in CSS px relative to its border box. */
export function textRects(locator: Locator): Promise<Rect[]> {
  return locator.evaluate((root: HTMLElement) => {
    const origin = root.getBoundingClientRect();
    const out: { x: number; y: number; width: number; height: number }[] = [];
    const push = (r: DOMRect | { left: number; top: number; width: number; height: number }) => {
      if (r.width > 0 && r.height > 0)
        out.push({
          x: r.left - origin.left,
          y: r.top - origin.top,
          width: r.width,
          height: r.height,
        });
    };
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent?.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const r of range.getClientRects()) push(r);
    }
    // Form controls draw their value (and placeholder) without a text node: mask the content box.
    const controls = root.matches("input, textarea, select")
      ? [root]
      : [...root.querySelectorAll<HTMLElement>("input, textarea, select")];
    for (const el of controls) {
      const s = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const px = (v: string) => parseFloat(v) || 0;
      const left = r.left + px(s.borderLeftWidth) + px(s.paddingLeft);
      const top = r.top + px(s.borderTopWidth) + px(s.paddingTop);
      push({
        left,
        top,
        width: r.right - px(s.borderRightWidth) - px(s.paddingRight) - left,
        height: r.bottom - px(s.borderBottomWidth) - px(s.paddingBottom) - top,
      });
    }
    return out;
  });
}

/** Boxes of the visible (effective opacity above 0, displayed) images inside the element, in CSS px. */
export function imageRects(locator: Locator): Promise<Rect[]> {
  return locator.evaluate((root: HTMLElement) => {
    const origin = root.getBoundingClientRect();
    const out: { x: number; y: number; width: number; height: number }[] = [];
    for (const img of root.querySelectorAll<HTMLElement>("img")) {
      let opacity = 1;
      let shown = true;
      for (let el: HTMLElement | null = img; el; el = el.parentElement) {
        const s = getComputedStyle(el);
        opacity *= Number(s.opacity);
        if (s.display === "none" || s.visibility === "hidden") shown = false;
      }
      const r = img.getBoundingClientRect();
      if (shown && opacity > 0 && r.width > 0 && r.height > 0)
        out.push({
          x: r.left - origin.left,
          y: r.top - origin.top,
          width: r.width,
          height: r.height,
        });
    }
    return out;
  });
}

/**
 * Rounded corners of painted elements (radius x radius square plus corner-circle centre, CSS px
 * relative to the element) and the icon count.
 */
export function shapeRegions(locator: Locator): Promise<{ corners: CornerZone[]; icons: number }> {
  return locator.evaluate((root: HTMLElement) => {
    const origin = root.getBoundingClientRect();
    const corners: {
      x: number;
      y: number;
      width: number;
      height: number;
      radius: number;
      cx: number;
      cy: number;
    }[] = [];
    for (const el of [root, ...root.querySelectorAll<HTMLElement>("*")]) {
      const s = getComputedStyle(el);
      const painted =
        !/rgba\(0, 0, 0, 0\)|transparent/.test(s.backgroundColor) ||
        parseFloat(s.borderTopWidth) > 0 ||
        s.boxShadow !== "none";
      if (!painted) continue;
      const r = el.getBoundingClientRect();
      const x = r.left - origin.left;
      const y = r.top - origin.top;
      const radii = [
        [s.borderTopLeftRadius, x, y],
        [s.borderTopRightRadius, x + r.width, y],
        [s.borderBottomRightRadius, x + r.width, y + r.height],
        [s.borderBottomLeftRadius, x, y + r.height],
      ] as const;
      radii.forEach(([value, cx, cy], i) => {
        const radius = Math.min(parseFloat(value) || 0, r.width / 2, r.height / 2);
        if (radius <= 0) return;
        const left = i === 0 || i === 3;
        const top = i < 2;
        corners.push({
          x: left ? cx : cx - radius,
          y: top ? cy : cy - radius,
          width: radius,
          height: radius,
          radius,
          // Centre of the corner circle.
          cx: left ? cx + radius : cx - radius,
          cy: top ? cy + radius : cy - radius,
        });
      });
    }
    return { corners, icons: root.querySelectorAll("svg").length };
  });
}

export const baselineFile = (project: string, name: string) =>
  join(process.cwd(), "e2e", "figma-baseline", project, `${name}.png`);

/** Screenshot of the element compared with its Figma baseline; text regions masked. */
export async function compareWithFigma(
  locator: Locator,
  name: string,
  /** maskText: false exists only to prove what the text mask removes (calibration spec). */
  options: {
    maskText?: boolean;
    maskOutside?: Locator;
    maskElements?: Locator[];
    maskImages?: boolean;
    imagePad?: number;
    cornerCap?: number;
    iconBudget?: number;
    extraBudget?: number;
  } = {},
): Promise<PixelResult> {
  const info = test.info();
  const file = baselineFile(info.project.name, name);
  // Read-only: baselines come from Figma (`pnpm figma:baselines`), never from a Chrome render,
  // whatever --update-snapshots says.
  if (!existsSync(file))
    throw new Error(
      `No Figma baseline ${file}. Add { name: "${name}", nodeId, project: "${info.project.name}" } to e2e/figma-baseline/manifest.json and run pnpm figma:baselines ${name}.`,
    );
  const expected = readFileSync(file);
  await locator.page().evaluate(() => document.fonts.ready);
  // Scroll first: locator.screenshot() scrolls an element that is not fully in view, and the mask boxes
  // (maskOutside, maskElements) are measured after it, so `box` must be taken at the same scroll position.
  await locator.scrollIntoViewIfNeeded();
  const restore = await snapToPixelGrid(locator);
  try {
    const box = await locator.boundingBox();
    if (!box) throw new Error(`${locator} is not visible`);
    const actual = await locator.screenshot({ animations: "disabled", caret: "hide" });
    const { width, height } = PNG.sync.read(actual);
    const scale = width / box.width;
    const text =
      options.maskText === false
        ? []
        : toPixelRects(await textRects(locator), scale, TEXT_PAD, width, height);
    if (options.maskOutside) {
      // Mask everything in the frame except the given element (e.g. a shadow bleed whose rendering
      // differs between Figma and Chrome; the shadow values are checked by the strict layer).
      const inner = await options.maskOutside.boundingBox();
      if (!inner) throw new Error(`${options.maskOutside} is not visible`);
      const x = inner.x - box.x;
      const y = inner.y - box.y;
      const bands = [
        { x: 0, y: 0, width: box.width, height: y },
        { x: 0, y: y + inner.height, width: box.width, height: box.height - y - inner.height },
        { x: 0, y, width: x, height: inner.height },
        { x: x + inner.width, y, width: box.width - x - inner.width, height: inner.height },
      ];
      // The corner squares outside the rounded shape also hold shadow; the arc itself is not masked
      // by this (only its outer square is), so a wrong radius still fails the strict layer.
      // Each corner uses its own radius (a bottom sheet rounds only the top corners).
      const [tl, tr, br, bl] = await options.maskOutside.evaluate((el) => {
        const s = getComputedStyle(el);
        return [
          s.borderTopLeftRadius,
          s.borderTopRightRadius,
          s.borderBottomRightRadius,
          s.borderBottomLeftRadius,
        ].map((v) => parseFloat(v) || 0);
      });
      const squares = [
        [x, y, tl!],
        [x + inner.width - tr!, y, tr!],
        [x, y + inner.height - bl!, bl!],
        [x + inner.width - br!, y + inner.height - br!, br!],
      ]
        .filter(([, , r]) => r! > 0)
        .map(([sx, sy, r]) => ({ x: sx!, y: sy!, width: r!, height: r! }));
      text.push(...toPixelRects([...bands, ...squares], scale, 0, width, height));
    }
    for (const el of options.maskElements ?? []) {
      // A child Figma places on a half pixel (an odd-width item centred in an even-width column) is
      // drawn with blended edge columns in Figma, while Chrome snaps its border and fill to whole pixels.
      // Its border box is masked here; its values and position are checked by the strict layer and the
      // spec, and its pixels by the component's own baseline.
      const r = await el.boundingBox();
      if (!r) throw new Error(`${el} is not visible`);
      text.push(
        ...toPixelRects(
          [{ x: r.x - box.x, y: r.y - box.y, width: r.width, height: r.height }],
          scale,
          1,
          width,
          height,
        ),
      );
    }
    if (options.maskImages) {
      // Raster pictures are resampled (and, for Figma image fills, filtered) differently by Figma and
      // Chrome, so every visible <img> is masked; the box, radius, border and shadow around it are
      // checked by the strict layer and its source by the specs. Hidden images (opacity 0) stay compared.
      text.push(
        ...toPixelRects(await imageRects(locator), scale, options.imagePad ?? 0, width, height),
      );
    }
    const shapes = await shapeRegions(locator);
    // Icons inside masked elements are not compared, so they get no allowance either. Only icons inside the compared
    // element count: a mask outside it (the page stripes beside a full-width row) must not lower the allowance of the
    // icons that are compared (a negative count gave a negative budget, Blog Task 6 e2e).
    const root = await locator.elementHandle();
    for (const el of options.maskElements ?? [])
      shapes.icons -= await el
        .locator("svg")
        .evaluateAll((svgs, r) => svgs.filter((svg) => (r as Element).contains(svg)).length, root);
    shapes.icons = Math.max(0, shapes.icons);
    const corners = shapes.corners.flatMap((c) =>
      toPixelRects([c], scale, 0, width, height).map((r) => ({
        ...r,
        radius: c.radius * scale,
        cx: c.cx * scale,
        cy: c.cy * scale,
      })),
    );
    const result = compareOutsideText(actual, expected, {
      text,
      corners,
      icons: shapes.icons,
      cornerCap: options.cornerCap,
      iconBudget: options.iconBudget,
      extraBudget: options.extraBudget,
    });
    if (!result.pass) {
      writeFileSync(info.outputPath(`${name}-actual.png`), actual);
      writeFileSync(info.outputPath(`${name}-expected.png`), expected);
      if (!result.sizeMismatch)
        writeFileSync(info.outputPath(`${name}-diff.png`), PNG.sync.write(result.diff));
    }
    return result;
  } finally {
    await restore();
  }
}

/**
 * Visual layer: the element must equal e2e/figma-baseline/<project>/<name>.png outside its text:
 * same pixel size, and at threshold 0.01 at most otherBudget(icons) differing pixels off the corner
 * arcs plus cornerBudget(radius) on each rounded corner's anti-aliasing band (e2e/support/figma-pixels.ts).
 * Text, and the radius value, are checked by expectMatchesFigma instead: give every `.figma.ts`
 * variant its `radius`, and call expectMatchesFigma separately (own locator) for each rounded child
 * element, such as an input's inner box, because the strict layer only measures the locator element.
 * On failure actual/expected/diff PNGs go to the test output.
 */
export async function expectScreenshotMatchesFigma(
  locator: Locator,
  name: string,
  /**
   * maskOutside: compare only this element inside the frame (the rest is masked).
   * maskElements: mask these elements' border boxes (+1px), for a child Figma draws on a half pixel.
   * maskImages: mask the visible <img> boxes (resampling and Figma image-fill filters differ), grown by
   * imagePad px for a drop shadow around them (Figma's shadow bleed renders darker than Chrome's).
   * iconBudget: allowance per icon (default 4; measured 15 to 21 differing pixels on a diagonal 18px arrow).
   * cornerCap: per-corner allowance cap for large radii (default 16; measured 18 to 21 on r=13 pill corners).
   * extraBudget: pixels for a named, measured non-icon difference (see figma-pixels Regions.extraBudget).
   */
  options: {
    maskOutside?: Locator;
    maskElements?: Locator[];
    maskImages?: boolean;
    imagePad?: number;
    cornerCap?: number;
    iconBudget?: number;
    extraBudget?: number;
  } = {},
): Promise<void> {
  const r = await compareWithFigma(locator, name, options);
  if (r.sizeMismatch)
    throw new Error(`${name}: screenshot size differs from Figma: ${r.sizeMismatch}`);
  if (!r.pass) {
    const b = r.diffBox!;
    const overCorners = r.corners
      .filter((c) => c.pixels > c.budget)
      .map((c) => `corner at ${c.zone.x},${c.zone.y}: ${c.pixels} > ${c.budget}`);
    throw new Error(
      `${name}: ${r.diffPixels} non-text pixels differ from Figma ` +
        `(outside corners ${r.otherPixels}, budget ${r.otherBudget}` +
        `${overCorners.length ? `; ${overCorners.join("; ")}` : ""}), ` +
        `in the box x=${b.x} y=${b.y} ${b.width}x${b.height}. See ${name}-diff.png in the test output.`,
    );
  }
}
