// Pure comparison behind expectMatchesFigma: no browser, so it is unit-tested with Vitest.
import type { ComponentFigma } from "../../src/shared/lib/figma-types";
import type { FigmaSource } from "../../scripts/figma/build-figma-types.mjs";

export type FigmaExpected = ComponentFigma[string];
export type FigmaTheme = { mode: "light" | "dark"; accent: string };
export type Rgba = [number, number, number, number];

/** Raw values read from the browser: bounding box plus computed-style strings. */
export type Measured = {
  width: number;
  height: number;
  /** top, right, bottom, left */
  padding: [string, string, string, string];
  display: string;
  flexDirection: string;
  rowGap: string;
  columnGap: string;
  /** top-left, top-right, bottom-right, bottom-left */
  radius: [string, string, string, string];
  /** top, right, bottom, left */
  borderWidth: [string, string, string, string];
  borderColor: [string, string, string, string];
  background: string;
  color: string;
  fontFamily: string;
  fontSize: string;
  lineHeight: string;
  fontWeight: string;
  letterSpacing: string;
  boxShadow: string;
  opacity: string;
};

const BOX_TOLERANCE = 0.5;
const PX_TOLERANCE = 0.01;
const CHANNEL_TOLERANCE = 1;
const ALPHA_TOLERANCE = 0.01;

export function hexToRgba(hex: string): Rgba {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(hex);
  if (!m) throw new Error(`not a hex colour: ${hex}`);
  let h = m[1]!;
  if (h.length === 3) h = [...h].map((c) => c + c).join("");
  const n = (i: number) => parseInt(h.slice(i, i + 2), 16);
  return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1];
}

/** Parses Chrome's computed colour forms: rgb(), rgba() and color(srgb r g b / a). */
export function parseCssColor(css: string): Rgba {
  const value = css.trim();
  const rgb = /^rgba?\(\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\s*\)$/.exec(value);
  if (rgb) return [+rgb[1]!, +rgb[2]!, +rgb[3]!, rgb[4] === undefined ? 1 : +rgb[4]];
  const srgb = /^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\s*\)$/.exec(
    value,
  );
  if (srgb)
    return [
      +srgb[1]! * 255,
      +srgb[2]! * 255,
      +srgb[3]! * 255,
      srgb[4] === undefined ? 1 : +srgb[4],
    ];
  throw new Error(`unsupported computed colour: ${css}`);
}

/** The hex value a token has for the theme, following the accent ramp where tokens.css does. */
export function resolveToken(name: string, theme: FigmaTheme, data: FigmaSource): string {
  const ramp = data.accent[theme.accent];
  if (!ramp) throw new Error(`unknown accent "${theme.accent}"`);
  const follow = data.accentFollow[name];
  if (follow) {
    const step = String(follow[theme.mode === "light" ? 0 : 1]);
    const hex = ramp[step];
    if (!hex) throw new Error(`accent ${theme.accent} has no step ${step}`);
    return hex;
  }
  const token = data.tokens[name];
  if (!token) throw new Error(`unknown token "${name}"`);
  // An OPEN Dark value is not declared in .dark, so it inherits Light.
  return theme.mode === "dark" ? (token.dark ?? token.light) : token.light;
}

const sameColor = (a: Rgba, b: Rgba) =>
  a.slice(0, 3).every((v, i) => Math.abs(v - b[i]!) <= CHANNEL_TOLERANCE) &&
  Math.abs(a[3] - b[3]) <= ALPHA_TOLERANCE;

const toPx = (value: string) => (value === "normal" ? 0 : parseFloat(value));
const near = (a: number, b: number, tolerance = PX_TOLERANCE) => Math.abs(a - b) <= tolerance;

const EMPTY_SHADOW = /^rgba\(0, 0, 0, 0\) 0px 0px 0px 0px$/;

/** Splits a computed box-shadow into layers and drops Tailwind's empty ring/inset placeholders. */
function shadowLayers(css: string): string[] {
  if (css === "none") return [];
  return css
    .split(/,(?![^(]*\))/)
    .map((l) => l.trim())
    .filter((l) => !EMPTY_SHADOW.test(l));
}

/**
 * Compares a measurement to the Figma values for one variant. Returns one line per mismatch
 * (each starts with the property name); an empty list means it matches.
 */
export function compareFigma(
  m: Measured,
  e: FigmaExpected,
  theme: FigmaTheme,
  data: FigmaSource,
): string[] {
  if (!data.accent[theme.accent]) throw new Error(`unknown accent "${theme.accent}"`);
  const problems: string[] = [];
  const fail = (prop: string, expected: unknown, actual: unknown) =>
    problems.push(`${prop}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  const token = (name: string) => hexToRgba(resolveToken(name, theme, data));
  const colorCheck = (prop: string, name: string, actual: string) => {
    const expected = name === "transparent" ? ([0, 0, 0, 0] as Rgba) : token(name);
    if (!sameColor(parseCssColor(actual), expected))
      fail(prop, `${name} = rgba(${expected.join(", ")})`, actual);
  };

  if (e.width !== undefined && !near(m.width, e.width, BOX_TOLERANCE))
    fail("width", e.width, m.width);
  if (e.height !== undefined && !near(m.height, e.height, BOX_TOLERANCE))
    fail("height", e.height, m.height);
  if (e.padding && !e.padding.every((v, i) => near(toPx(m.padding[i]!), v)))
    fail("padding", e.padding, m.padding);
  if (e.gap !== undefined) {
    const gap = m.flexDirection.startsWith("column") ? m.rowGap : m.columnGap;
    if (!near(toPx(gap), e.gap)) fail("gap", e.gap, gap);
  }
  if (e.radius !== undefined) {
    const corners =
      typeof e.radius === "number" ? [e.radius, e.radius, e.radius, e.radius] : e.radius;
    if (!m.radius.every((r, i) => near(toPx(r), corners[i]!))) fail("radius", e.radius, m.radius);
  } else if (m.radius.some((r) => toPx(r) > 0)) {
    // The visual layer tolerates corner anti-aliasing, so the radius must be pinned here.
    problems.push(
      `radius: the element is rounded (${m.radius.join(" ")}) but the Figma values give no radius; add radius to the .figma.ts variant`,
    );
  }
  if (e.border) {
    const w = e.border.width;
    const sides = typeof w === "number" ? [w, w, w, w] : w;
    if (!m.borderWidth.every((v, i) => near(toPx(v), sides[i]!)))
      fail("border width", e.border.width, m.borderWidth);
    // Only the drawn sides carry the border colour.
    const drawn = m.borderColor.filter((_, i) => sides[i]! > 0);
    for (const side of new Set(drawn)) colorCheck("border color", e.border.color, side);
  }
  if (e.background !== undefined) colorCheck("background", e.background, m.background);
  if (e.color !== undefined) colorCheck("color", e.color, m.color);
  if (e.font !== undefined) {
    const style = data.textStyles[e.font];
    if (!style) throw new Error(`unknown text style "${e.font}"`);
    if (!m.fontFamily.includes(style.family))
      fail("font family", `${e.font}: ${style.family}`, m.fontFamily);
    if (!near(toPx(m.fontSize), style.size))
      fail("font size", `${e.font}: ${style.size}px`, m.fontSize);
    // `lineHeight` (px) pins a line box that Figma rounds to whole pixels while Chrome's `normal` differs.
    const lh = style.lineHeight;
    const lineOk =
      e.lineHeight !== undefined
        ? m.lineHeight !== "normal" && near(toPx(m.lineHeight), e.lineHeight)
        : lh === "normal"
          ? m.lineHeight === "normal"
          : m.lineHeight !== "normal" &&
            near(toPx(m.lineHeight), typeof lh === "number" ? lh * style.size : parseFloat(lh));
    if (!lineOk) fail("font line-height", `${e.font}: ${e.lineHeight ?? lh}`, m.lineHeight);
    if (Number(m.fontWeight) !== style.weight)
      fail("font weight", `${e.font}: ${style.weight}`, m.fontWeight);
    if (!near(toPx(m.letterSpacing), style.letterSpacing))
      fail("font letter-spacing", `${e.font}: ${style.letterSpacing}px`, m.letterSpacing);
  }
  if (e.shadow !== undefined) {
    const expected = data.shadows[e.shadow];
    if (expected === undefined) throw new Error(`unknown shadow "${e.shadow}"`);
    const actual = shadowLayers(m.boxShadow).join(", ");
    if (actual !== expected) fail("shadow", `${e.shadow}: ${expected}`, m.boxShadow);
  }
  if (e.opacity !== undefined && !near(Number(m.opacity), e.opacity, 0.001))
    fail("opacity", e.opacity, m.opacity);
  return problems;
}
