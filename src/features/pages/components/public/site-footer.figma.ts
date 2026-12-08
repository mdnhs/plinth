// Figma values of the site footer, read with the hosted get_design_context + get_metadata (2026-12-07).
// Rows on the 404 frames: 1920 `63:1088` / `63:1102` (wordmark `63:1090`, nav `63:1093`, menu `63:1094`, bar
// `63:1104`, legal `63:1106`, Back to top `124:924`), 1440 `2019:3249` / `2019:3263`, 768 `73:1394` / `73:1408`
// (wordmark `73:1396`), 390 `65:4960` / `65:4974` (wordmark `65:4962`, menu `65:4966`, bar `65:4976`).
// Undrawn (strict only): the 390 bar height (OD-217: copyright above the legal row with a gap of 8, the bar grows),
// 320, the footer without License or legal links, one-word and long names (OD-214, OD-216).
import type { ComponentFigma } from "@/shared/lib/figma-types";

export type Width = 1920 | 1440 | 768 | 390;
const columnOf = (w: Width) => (w >= 1440 ? 896 : w);
/** The column's content width: 894 inside the 1px sides from 1440. */
export const contentOf = (w: Width) => (w >= 1440 ? 894 : w);
const padX = (w: Width) => (w === 390 ? 20 : 32);
const sideBorder = (w: Width) =>
  w >= 1440
    ? {
        border: {
          width: [0, 1, 0, 1] as [number, number, number, number],
          color: "border" as const,
        },
      }
    : {};

/** The drawn Nav Link widths (`63:1095`..`63:1101`), 44 high, padding 13 / 12. */
export const NAV_LINK_WIDTHS: Record<string, number> = {
  Experience: 93,
  Projects: 76,
  GitHub: 67,
  Stack: 59,
  Education: 86,
  Blog: 51,
  Contact: 75,
};

/** The footer row at one width (PGS-060, PGS-061). */
export function siteFooterFigma(w: Width) {
  const desktop = w >= 1440;
  const mobile = w === 390;
  const lineHeight = desktop ? 149 : w === 768 ? 141 : 68;
  const font = desktop
    ? ("display-wordmark-desktop" as const)
    : w === 768
      ? ("display-wordmark-tablet" as const)
      : ("display-wordmark-mobile" as const);
  return {
    footerInner: { width: columnOf(w), background: "background", radius: 0, ...sideBorder(w) },
    wordmark: {
      width: contentOf(w),
      height: desktop ? 402 : w === 768 ? 386 : 204,
      padding: mobile ? [40, 20, 28, 20] : [56, 32, 48, 32],
      radius: 0,
    },
    wordmarkLine: { font, height: lineHeight, lineHeight },
    // 390: the menu wraps to two rows of 44 (`65:4966`, 4 + 3 drawn items; 4 + 1 with the sample's About).
    nav: {
      width: contentOf(w),
      height: mobile ? 112 : 68,
      padding: mobile ? [0, 20, 24, 8] : [0, 32, 24, 20],
      radius: 0,
    },
    menu: { height: mobile ? 88 : 44, gap: 4 },
    navLink: {
      height: 44,
      padding: [13, 12, 13, 12],
      radius: 8,
      color: "muted-foreground",
      font: "label-small",
    },
  } satisfies ComponentFigma;
}

/** The footer bottom row at one width (PGS-065..PGS-067); 390 follows OD-217 (undrawn height). */
export function footerBottomFigma(w: Width) {
  const mobile = w === 390;
  return {
    bottomRow: {
      width: w,
      height: mobile ? 89 : 65,
      border: { width: [1, 0, 0, 0], color: "border" },
    },
    bottomInner: { width: columnOf(w), background: "background", radius: 0, ...sideBorder(w) },
    bar: {
      width: contentOf(w),
      height: mobile ? 88 : 64,
      padding: [24, padX(w), 24, padX(w)],
      radius: 0,
    },
    copyright: { height: 16, color: "muted-foreground", font: "mono-small", lineHeight: 16 },
    // License 51, Privacy Policy 101, Terms 36 wide; the separators 1x12 `border`, 12 apart.
    // Radius 4 (`radius-xs`) only shapes the focus ring (no fill or border at rest), as the Text Link.
    legalLink: {
      height: 16,
      color: "muted-foreground",
      font: "mono-small",
      lineHeight: 16,
      radius: 4,
    },
    separator: { width: 1, height: 12, background: "border", radius: 0 },
    // 96 wide in Figma: its 80px label is Geist Mono 11 x 7.2 = 79.2 in Chrome (Figma rounds the text box up), so the
    // width is left to the text and the right edge is pinned by the offsets.
    backToTop: {
      height: 16,
      gap: 4,
      color: "muted-foreground",
      font: "mono-small",
      lineHeight: 16,
      radius: 4,
    },
  } satisfies ComponentFigma;
}

/** Offsets inside the bar (`63:1104` metadata): the copyright and the legal row at y 24 (390: 24 and 48, OD-217). */
export function barOffsets(w: Width) {
  if (w === 390) return { copyright: { x: 20, y: 24 }, legal: { x: 20, y: 48 } };
  return { copyright: { x: 32, y: 24 }, legal: { x: contentOf(w) - 32 - 346, y: 24 } };
}
