import type { Locator } from "@playwright/test";
import { hexToRgba, resolveToken, type FigmaTheme, type Rgba } from "./figma-compare";
import { figmaData } from "./figma-data";

/**
 * A computed colour property resolved to sRGB 0..255 plus alpha by painting it on a 1x1 canvas, so any
 * computed form (rgb, color(srgb), oklab from a `bg-x/85` colour-mix) compares like the others.
 */
export function resolvedRgba(
  locator: Locator,
  property: "backgroundColor" | "color" | "borderTopColor",
): Promise<Rgba> {
  return locator.evaluate((el, prop) => {
    const value = getComputedStyle(el)[prop];
    const c = document.createElement("canvas");
    c.width = c.height = 1;
    const ctx = c.getContext("2d")!;
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = value;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    // Canvas stores un-premultiplied 8-bit values; a fully transparent pixel loses its colour.
    return [r!, g!, b!, Math.round((a! / 255) * 100) / 100] as [number, number, number, number];
  }, property);
}

/** The token's sRGB value for the theme (accent tokens through the ramp), as 0..255 plus alpha. */
export function tokenRgba(token: string, theme: FigmaTheme): Rgba {
  return hexToRgba(resolveToken(token, theme, figmaData()));
}

/** An accent ramp step (50..950) for the theme's accent, as 0..255 plus alpha. */
export function accentRgba(step: number, theme: FigmaTheme): Rgba {
  const hex = figmaData().accent[theme.accent]?.[String(step)];
  if (!hex) throw new Error(`accent ${theme.accent} has no step ${step}`);
  return hexToRgba(hex);
}

/** Channels within 1 (8-bit rounding of a canvas read), alpha within 0.01. */
export function nearRgba(actual: Rgba, expected: Rgba): boolean {
  return (
    actual.slice(0, 3).every((v, i) => Math.abs(v - expected[i]!) <= 1) &&
    Math.abs(actual[3] - expected[3]) <= 0.01
  );
}
