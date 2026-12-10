// Figma values of the public GitHub section, read with the hosted get_design_context (`34:232`, `65:3625`, `65:1729`,
// `34:618`, `56:374`, `56:752`) and get_screenshot (`55:303`, `65:3622`, `65:1726`) on 2026-12-10. Rows (divider +
// header + content): 1920 `55:349` / `54:3725` / `54:3727`; 1440 the same 896 column (in `2062:5744`); 768 `65:3619`
// / `65:3620` / `65:3623`; 390 `65:1724` / `65:1727`. The card is 830 wide from 1440 (the grid fits exactly), 704 at
// 768 and 350 at 390, where the card's `items-end` puts the 792px grid at x -107 and -461 (the latest weeks; OD-271).
// The loading `56:374` and error `56:752` frames are drawn once (896 wide state frames with a note above the card, so
// their cards are 832): in the page they take the content width (830 / 704 / 350). Undrawn (strict only, nearest drawn
// look): loading and error at 768 and 390, the error card's body wrapping at 390.
import type { ComponentFigma, TokenName } from "@/shared/lib/figma-types";

export type Width = 1920 | 1440 | 768 | 390;
const columnOf = (w: Width) => (w >= 1440 ? 896 : w);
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

/** The drawn "GitHub section" frame's width: 894 inside the column's borders from 1440, the page width below. */
export const sectionOf = (w: Width) => (w >= 1440 ? 894 : w);
/** The cards' width: 830 from 1440, 704 at 768, 350 at 390. */
export const contentOf = (w: Width) => sectionOf(w) - 2 * padX(w);
/** The ready card's height: 196, and 220 at 390 where the legend wraps under the total 8px below (`65:2112`). */
export const cardOf = (w: Width) => (w === 390 ? 220 : 196);
/** The grid's x inside the card: 19 (border + padding) where it fits, else its right edge 19 from the card's right. */
export const gridXOf = (w: Width) => (w >= 1440 ? 19 : contentOf(w) - 19 - 792);

/** Each level's fill as bound in `34:251` and the legend `34:620`: L0 is `muted`, L1..L4 `chart-heat-1..4`. */
export const LEVEL_FILL: Record<0 | 1 | 2 | 3 | 4, TokenName> = {
  0: "muted",
  1: "chart-heat-1",
  2: "chart-heat-2",
  3: "chart-heat-3",
  4: "chart-heat-4",
};

/** The section rows and the ready card at one width (GHB-060, GHB-061). */
export function githubSectionFigma(w: Width) {
  const content = contentOf(w);
  return {
    headerRow: {
      width: w,
      height: w === 390 ? 104 : 111,
      border: { width: [0, 0, 1, 0], color: "border" },
    },
    headerInner: { width: columnOf(w), background: "background", ...sideBorder(w) },
    sectionHeader: {
      width: sectionOf(w),
      height: w === 390 ? 103 : 110,
      padding: [24, padX(w), 24, padX(w)],
      background: "background",
      radius: 0,
    },
    // 390: Bricolage Bold 24 on a 29px line (no text style, as the other home headers).
    title:
      w === 390
        ? { color: "foreground", lineHeight: 29 }
        : { color: "foreground", font: "heading-h2" },
    suffix: { color: "muted-foreground", font: "label-default" },
    subtitle: { height: 22, color: "foreground-secondary", font: "body-small" },
    contentInner: {
      width: columnOf(w),
      height: w === 390 ? 300 : 276,
      background: "background",
      ...sideBorder(w),
    },
    section: {
      width: sectionOf(w),
      height: w === 390 ? 300 : 276,
      padding: [0, padX(w), 48, padX(w)],
    },
    body: { width: content, height: 32 + cardOf(w), padding: [32, 0, 0, 0] },
    card: {
      width: content,
      height: cardOf(w),
      padding: [18, 18, 16, 18],
      gap: 12,
      radius: 14,
      border: { width: 1, color: "border" },
      background: "card",
    },
    monthLabels: { width: 792, height: 16, color: "foreground", font: "label-xsmall" },
    grid: { width: 792, height: 102, gap: 3 },
    footer: { width: content - 38, height: w === 390 ? 42 : 18 },
    total: { height: 18, color: "foreground", font: "label-small" },
    // Caption's auto line height rounds to 16 in Figma (the swatch row); Chrome's "normal" is 17 for Manrope 12.
    legend: {
      width: 152,
      height: 16,
      gap: 4,
      color: "muted-foreground",
      font: "caption",
      lineHeight: 16,
    },
  } satisfies ComponentFigma;
}

/** One cell or legend swatch (`34:252`, `34:623`): 12px, radius-xs, its level's fill. */
export const cellFigma = (level: 0 | 1 | 2 | 3 | 4) =>
  ({
    cell: { width: 12, height: 12, radius: 4, background: LEVEL_FILL[level] },
  }) satisfies ComponentFigma;

/** The loading card `56:376` at the content width (GHB-065): the skeleton grid and the footer's two bars. */
export function githubLoadingFigma(w: Width) {
  return {
    card: {
      width: contentOf(w),
      height: 162,
      padding: [18, 18, 16, 18],
      gap: 12,
      radius: 14,
      border: { width: 1, color: "border" },
      background: "card",
    },
    skeleton: { width: 792, height: 102, gap: 3 },
    skeletonCell: { width: 12, height: 12, radius: 4, background: "muted" },
    footer: { width: contentOf(w) - 38, height: 12 },
    // At 390 (undrawn) the 312px footer is narrower than the drawn 200 + 120 bars: both shrink by their share.
    barStart: { width: w === 390 ? 195 : 200, height: 12, radius: 8, background: "muted" },
    barEnd: { width: w === 390 ? 117 : 120, height: 12, radius: 8, background: "muted" },
  } satisfies ComponentFigma;
}

/** The error card `56:754` at the content width (GHB-066); 205 high where the body fits one line (from 768). */
export function githubErrorFigma(w: Width) {
  return {
    card: {
      width: contentOf(w),
      ...(w === 390 ? {} : { height: 205 }),
      // The dashed `border` outline is drawn by a decorative layer over a transparent 1px border (Chrome's dashed
      // style draws 3px dashes, Figma 6px ones); the e2e asserts it separately.
      padding: [48, 24, 48, 24],
      gap: 12,
      radius: 14,
      background: "card",
    },
    title: { height: 19, color: "foreground", font: "heading-h4" },
    body: { color: "foreground-secondary", font: "body-small" },
    actions: { width: 209, height: 42, gap: 8, padding: [6, 0, 0, 0] },
    retry: {
      width: 88,
      height: 36,
      padding: [8, 14, 8, 14],
      gap: 8,
      radius: 8,
      border: { width: 1, color: "input" },
      background: "background",
      color: "foreground",
      font: "label-small",
    },
    link: {
      width: 113,
      height: 34,
      padding: [8, 10, 8, 10],
      color: "muted-foreground",
      font: "label-small",
    },
  } satisfies ComponentFigma;
}

/**
 * The hero "Proof stats" row with all four stats (GHB-082), read with get_metadata on 2026-12-10: 1920 `123:7330`
 * (830 x 63), 768 `123:7344` (704 x 79, the GitHub label wraps) and 390 `123:7358` (350 x 133, a 2 x 2 wrap of 168px
 * stats with gap 12, the GitHub stat opening the second row). A 1px `border` top and 20 padding-top; from 768 four
 * flexible columns divided by 1px `border` lines with 20 on each side (first and last without the outer 20); each stat
 * is a Display/Stat value (24) over a Caption `muted-foreground` label (16 a line), gap 2. `at` is the stat's offset in
 * the row's border box.
 */
export type HeroStatsWidth = 1920 | 768 | 390;

type FigmaValues = ComponentFigma[string];

export function githubHeroStatsFigma(w: HeroStatsWidth): {
  row: FigmaValues;
  stats: { at: { x: number; y: number }; figma: FigmaValues }[];
  value: FigmaValues;
  label: FigmaValues;
  githubLabelHeight: number;
} {
  const stats =
    w === 390
      ? [
          { at: { x: 0, y: 21 }, width: 168, height: 42 },
          { at: { x: 180, y: 21 }, width: 168, height: 42 },
          { at: { x: 0, y: 75 }, width: 168, height: 58 },
          { at: { x: 180, y: 75 }, width: 168, height: 42 },
        ]
      : w === 768
        ? [
            { at: { x: 0, y: 21 }, width: 165.25, height: 42 },
            { at: { x: 165.25, y: 21 }, width: 186.25, height: 42 },
            { at: { x: 351.5, y: 21 }, width: 186.25, height: 58 },
            { at: { x: 537.75, y: 21 }, width: 166.25, height: 42 },
          ]
        : [
            { at: { x: 0, y: 21 }, width: 196.75, height: 42 },
            { at: { x: 196.75, y: 21 }, width: 217.75, height: 42 },
            { at: { x: 414.5, y: 21 }, width: 217.75, height: 42 },
            { at: { x: 632.25, y: 21 }, width: 197.75, height: 42 },
          ];
  const columns = w !== 390;
  return {
    row: {
      width: w === 1920 ? 830 : w === 768 ? 704 : 350,
      height: w === 1920 ? 63 : w === 768 ? 79 : 133,
      padding: [20, 0, 0, 0],
      border: { width: [1, 0, 0, 0], color: "border" },
      radius: 0,
    },
    stats: stats.map(({ at, width, height }, i) => ({
      at,
      figma: {
        width,
        height,
        gap: 2,
        padding: columns ? [0, i === 3 ? 0 : 20, 0, i === 0 ? 0 : 20] : [0, 0, 0, 0],
        ...(columns && i > 0 ? { border: { width: [0, 0, 0, 1], color: "border" } } : {}),
        radius: 0,
      },
    })),
    value: { height: 24, font: "display-stat", color: "foreground", radius: 0 },
    label: { font: "caption", lineHeight: 16, color: "muted-foreground", radius: 0 },
    /** The GitHub stat's label: one line at 1920, two (32) at 768 and 390. */
    githubLabelHeight: w === 1920 ? 16 : 32,
  };
}
