// Figma values of the public Blog screens, read with the hosted get_design_context + get_metadata (2026-12-08).
// Home rows: 1920 `54:3746`/`54:3748`, 1440 `2019:2543`/`2019:2546`, 768 `65:4127`/`65:4130`, 390 `65:2231`/
// `65:2234`. List: 1920 `63:923`, 1440 `2019:3077` (header `2019:3092`, list `2019:3107`, pagination `2019:3115`),
// 768 `73:1237`, 390 `65:4803`. Post: 1920 `63:814`, 1440 `2019:3149` (header `2019:3164`, body `2019:3175`, share
// `2019:3183`, More posts `2019:3186`/`2019:3189`), 768 `73:1120`, 390 `65:4686`. Hover `146:8706`, Empty `56:766`
// (inside `Blog / Empty` `2062:13856`). Undrawn, strict only: the selected chip of another tag (the drawn active
// "All" look), a post without cover or tags, a long title (`58:394` look), a Bengali post, the skeleton (the row box),
// the copied toast (`59:459`).
import type { ComponentFigma } from "@/shared/lib/figma-types";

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
/** The row column inside the padding: 830 from 1440 (the 1px side borders), 704 at 768, 350 at 390. */
export const contentOf = (w: Width) => columnOf(w) - 2 * padX(w) - (w >= 1440 ? 2 : 0);
/** A Blog Post Row: 115 high (one line each), 161 at 390 (the stacked two-line variant `65:2238`). */
export const rowHeightOf = (w: Width) => (w === 390 ? 161 : 115);

/** One public Blog Post Row at a width (`60:377` default, `65:2238` stacked). */
export function rowFigma(w: Width) {
  return {
    row: {
      width: contentOf(w),
      height: rowHeightOf(w),
      padding: [20, 0, 20, 0],
      gap: 24,
      background: "transparent",
    },
    meta: { color: "muted-foreground", font: "mono-small" },
    title: { color: "foreground", font: "heading-h3" },
    excerpt: { color: "muted-foreground", font: "body-small" },
  } satisfies ComponentFigma;
}

/** The home Blog section at one width (BLG-061). */
export function homeSectionFigma(w: Width) {
  const col = columnOf(w);
  return {
    headerRow: {
      width: w,
      height: w === 390 ? 126 : 111,
      border: { width: [0, 0, 1, 0], color: "border" },
    },
    headerInner: { width: col, background: "background", ...sideBorder(w) },
    sectionHeader: {
      height: w === 390 ? 125 : 110,
      padding: [24, padX(w), 24, padX(w)],
      background: "background",
      radius: 0,
    },
    title:
      w === 390
        ? { color: "foreground", lineHeight: 29 }
        : { color: "foreground", font: "heading-h2" },
    subtitle: { color: "foreground-secondary", font: "body-small" },
    contentInner: {
      width: col,
      height: 8 + 3 * rowHeightOf(w) + 48,
      padding: [8, padX(w), 48, padX(w)],
      background: "background",
      ...sideBorder(w),
    },
  } satisfies ComponentFigma;
}

/** The `/blog` page at one width (BLG-064, BLG-065). */
export function listFigma(w: Width) {
  const col = columnOf(w);
  return {
    headerInner: {
      width: col,
      // 40 + 48 + 14 + 28 + 14 + 36 + 28; 390: the H2 title (36), a 2-line lead and two chip lines (72).
      height: w === 390 ? 260 : 208,
      padding: [40, padX(w), 28, padX(w)],
      gap: 14,
      background: "background",
      ...sideBorder(w),
    },
    title: { color: "foreground", font: w === 390 ? "heading-h2" : "heading-h1" },
    intro: { color: "foreground-secondary", font: "body-large" },
    chips: { height: w === 390 ? 72 : 36, gap: 6, padding: [6, 0, 0, 0] },
    chipActive: {
      width: 38,
      height: 28,
      padding: [6, 12, 6, 12],
      radius: 9999,
      background: "primary",
      color: "primary-foreground",
      font: "label-xsmall",
      lineHeight: 16,
    },
    chip: {
      height: 30,
      padding: [6, 12, 6, 12],
      radius: 9999,
      border: { width: 1, color: "border" },
      color: "foreground",
      font: "label-xsmall",
      lineHeight: 16,
    },
    listInner: {
      width: col,
      // 8 + 6 rows + the 60 pagination row + 24.
      height: 8 + 6 * rowHeightOf(w) + 60 + 24,
      padding: [8, padX(w), 24, padX(w)],
      background: "background",
      ...sideBorder(w),
    },
    pagination: { width: contentOf(w), height: 60, padding: [20, 0, 0, 0] },
    newer: {
      width: 113,
      height: 40,
      padding: [10, 16, 10, 16],
      gap: 8,
      radius: 8,
      border: { width: 1, color: "input" },
      background: "background",
      opacity: 0.5,
      color: "foreground",
      font: "label-small",
    },
    older: {
      width: 92,
      height: 40,
      padding: [10, 16, 10, 16],
      gap: 8,
      radius: 8,
      border: { width: 1, color: "input" },
      background: "background",
      color: "foreground",
      font: "label-small",
    },
    pageLabel: { color: "muted-foreground", font: "mono-small" },
  } satisfies ComponentFigma;
}

/** The post page at one width (BLG-068..BLG-070), the drawn article of `63:853`. */
export function postFigma(w: Width) {
  const col = columnOf(w);
  return {
    headerInner: {
      width: col,
      // 1440: 40 + 16 + 18 + 16 + 18 + 96 + 18 + 28 + 18 + 32 + 18 + 380 + 32 = 730 (a 2-line title, a 1-line lead);
      // 768: a 2-line lead (56), cover 320; 390: H2 3 lines (108), a 3-line lead (84), cover 200.
      height: w === 390 ? 618 : w === 768 ? 698 : 730,
      padding: [40, padX(w), 32, padX(w)],
      gap: 18,
      background: "background",
      ...sideBorder(w),
    },
    back: { color: "muted-foreground", font: "mono-small" },
    meta: { color: "muted-foreground", font: "mono-small" },
    title: { color: "foreground", font: w === 390 ? "heading-h2" : "heading-h1" },
    lead: { color: "foreground-secondary", font: "body-large" },
    author: { height: 32, gap: 10 },
    authorName: { color: "foreground", font: "label-small" },
    cover: {
      width: contentOf(w),
      height: w === 390 ? 200 : w === 768 ? 320 : 380,
      radius: 14,
      background: "muted",
    },
    bodyInner: {
      width: col,
      // 1440: 40 + 220 (article) + 18 + 48 (share) + 48; 390: the 296 article.
      height: w === 390 ? 450 : 374,
      padding: [40, padX(w), 48, padX(w)],
      gap: 18,
      background: "background",
      ...sideBorder(w),
    },
    article: { width: contentOf(w), height: w === 390 ? 296 : 220 },
    share: { height: 48, gap: 8, padding: [8, 0, 0, 0] },
    copy: {
      width: 114,
      height: 40,
      padding: [10, 16, 10, 16],
      gap: 8,
      radius: 8,
      border: { width: 1, color: "input" },
      background: "background",
      color: "foreground",
      font: "label-small",
    },
    linkedIn: {
      height: 38,
      padding: [10, 16, 10, 16],
      gap: 8,
      radius: 8,
      color: "foreground",
      font: "label-small",
    },
    moreHeaderRow: { width: w, height: w === 390 ? 79 : 86 },
    moreInner: {
      width: col,
      height: 8 + 2 * rowHeightOf(w) + 40,
      padding: [8, padX(w), 40, padX(w)],
      background: "background",
      ...sideBorder(w),
    },
  } satisfies ComponentFigma;
}

/** `Blog / Empty` card `56:766` (BLG-066) inside the list column. */
export const emptyFigma = {
  card: {
    padding: [48, 0, 48, 0],
    gap: 10,
    radius: 14,
    border: { width: 1, color: "border" },
  },
  badge: { width: 44, height: 44, radius: 9999, background: "muted" },
  // Figma's Heading/H4 box is 19px high (the shared EmptyState pins it: Chrome's `normal` is fractional).
  title: { color: "foreground", font: "heading-h4", lineHeight: 19 },
  description: { color: "muted-foreground", font: "body-small" },
} satisfies ComponentFigma;

/** The skeleton row (BLG-067, undrawn: the Blog Post Row box). */
export const skeletonFigma = {
  row: { padding: [20, 0, 20, 0], gap: 6 },
  bar: { radius: 8, background: "muted" },
} satisfies ComponentFigma;

/** The copied toast (`59:459`, undrawn here: the shared look). */
export const copiedToastFigma = {
  toast: {
    height: 46,
    padding: [12, 18, 12, 14],
    gap: 10,
    radius: 10,
    background: "primary",
    color: "primary-foreground",
    font: "label-small",
    shadow: "lg",
  },
} satisfies ComponentFigma;
