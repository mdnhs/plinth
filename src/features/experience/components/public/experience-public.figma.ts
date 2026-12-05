// Figma values of the public Experience screens, read with the hosted get_design_context + get_metadata
// (2026-12-05). Home rows: 1920 `54:3711`/`54:3713`, 1440 `2019:1881`/`2019:1884`, 768 `65:3527`/`65:3530`, 390
// `65:1631`/`65:1634`. List: 1920 `69:587`, 1440 `2019:2664`, 768 `73:1627`, 390 `69:1324`. Detail: 1920 `62:776`,
// 1440 `2062:6243`, 768 `2062:6559`, 390 `2062:6941`. Lightbox `2062:13849` (1440x900).
import type { ComponentFigma } from "@/shared/lib/figma-types";

type Width = 1920 | 1440 | 768 | 390;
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

const card: ComponentFigma[string] = {
  radius: 10,
  border: { width: 1, color: "border" },
  background: "card",
  padding: [18, 20, 18, 20],
};

/** The home Experience section at one width (EXP-061). */
export function homeSectionFigma(w: Width) {
  const col = columnOf(w);
  const content = col - 2 * padX(w) - (w >= 1440 ? 2 : 0);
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
    // 390: Bricolage Bold 24 on a 29px line (Figma `I65:1633;55:277`, no text style): the spec checks the size.
    title:
      w === 390
        ? { color: "foreground", lineHeight: 29 }
        : { color: "foreground", font: "heading-h2" },
    subtitle: { color: "foreground-secondary", font: "body-small" },
    action: { color: "foreground", font: "label-strong" },
    contentInner: {
      width: col,
      height: w === 390 ? 1509 : w === 768 ? 999 : 977,
      padding: [0, padX(w), 48, padX(w)],
      background: "background",
      ...sideBorder(w),
    },
    timeline: { width: content, padding: [32, 0, 0, 0] },
    item: { gap: 16 },
    rail: { width: 40 },
    logo: { width: 40, height: 40, radius: 10, border: { width: 1, color: "border" } },
    // 1.5px `border` in Figma = two 75% pixels: a 2px line at 75% `border` (strict checks the width).
    line: { width: 2 },
    // `Role dot` SVG: r 4.75, 1.5 stroke `muted-foreground` (#63636B), `background` fill.
    roleDot: { width: 11, height: 11, radius: 0 },
    content: { width: content - 56, gap: 10 },
    cardOpen: { ...card, width: content - 56, ...(w >= 1440 ? { height: 401 } : {}) },
    cardClosed: { ...card, width: content - 56, ...(w >= 1440 ? { height: 166 } : {}) },
    tags: { gap: 6 },
    tag: {
      height: 26,
      padding: [4, 10, 4, 10],
      radius: 9999,
      border: { width: 1, color: "border" },
      background: "background",
      color: "foreground",
      font: "label-xsmall",
      // Figma's 12px auto line is 16 (26 = 16 + 2 x 4 + 2); Chrome's normal Manrope line is 16.4.
      lineHeight: 16,
    },
    tagMore: {
      height: 24,
      padding: [4, 10, 4, 10],
      radius: 9999,
      background: "muted",
      color: "muted-foreground",
      font: "label-xsmall",
      lineHeight: 16,
    },
  } satisfies ComponentFigma;
}

/** The `/experience` page header at one width (EXP-063). */
export function listHeaderFigma(w: Width) {
  return {
    inner: {
      width: columnOf(w),
      height: w === 390 ? 262 : w === 768 ? 246 : 218,
      padding: [40, padX(w), 28, padX(w)],
      gap: 14,
      background: "background",
      ...sideBorder(w),
    },
    title: { color: "foreground", font: w === 390 ? "heading-h2" : "heading-h1" },
    intro: { color: "foreground-secondary", font: "body-large" },
    stats: { height: 46, gap: 24, padding: [6, 0, 0, 0] },
    statValue: { color: "foreground", font: "heading-h3" },
    statLabel: { color: "muted-foreground", font: "mono-eyebrow" },
  } satisfies ComponentFigma;
}

/** The detail page at one width (EXP-064, EXP-065). */
export function detailFigma(w: Width) {
  const col = columnOf(w);
  const content = col - 2 * padX(w) - (w >= 1440 ? 2 : 0);
  const large = (content - 12) / 2;
  const small = (content - 36) / 4;
  return {
    headerInner: {
      width: col,
      height: w === 390 ? 538 : w === 768 ? 356 : 326,
      padding: [40, padX(w), 40, padX(w)],
      gap: 24,
      background: "background",
      ...sideBorder(w),
    },
    back: { color: "muted-foreground", font: "mono-small" },
    titleBlock: { width: content, height: w === 390 ? 174 : 78, gap: w === 390 ? 14 : 16 },
    logo: { width: 56, height: 56, radius: 10, border: { width: 1, color: "border" } },
    title: { color: "foreground", font: w === 390 ? "heading-h2" : "heading-h1" },
    company: { color: "muted-foreground", font: "body-default" },
    dates: {
      height: 26,
      padding: [4, 10, 4, 10],
      radius: 9999,
      border: { width: 1, color: "border" },
      background: "secondary",
      color: "foreground",
      font: "mono-small",
    },
    summary: { color: "foreground", font: "body-large" },
    tag: {
      height: 24,
      padding: [3, 8, 3, 8],
      radius: 6,
      border: { width: 1, color: "border" },
      background: "secondary",
      color: "foreground",
      font: "mono-small",
    },
    bodyInner: {
      width: col,
      height: w === 390 ? 861 : w === 768 ? 892 : 931,
      padding: [40, padX(w), 48, padX(w)],
      gap: 32,
      background: "background",
      ...sideBorder(w),
    },
    gallery: { width: content, height: w === 390 ? 245 : w === 768 ? 394 : 457, gap: 14 },
    tileLarge: {
      width: large,
      height: (large * 2) / 3,
      radius: 10,
      border: { width: 1, color: "border" },
    },
    tileSmall: {
      width: small,
      height: (small * 2) / 3,
      radius: 10,
      border: { width: 1, color: "border" },
    },
    slide: { width: 280, height: 187, radius: 10, border: { width: 1, color: "border" } },
    chip: {
      padding: [5, 10, 5, 10],
      radius: 9999,
      background: "background",
      color: "foreground",
      font: "mono-eyebrow",
    },
    more: { background: "foreground", color: "background" },
    next: {
      width: content,
      height: w === 390 ? 128 : 106,
      padding: [18, 20, 18, 20],
      radius: 10,
      border: { width: 1, color: "border" },
    },
    nextButton: { width: 85, height: 38, radius: 8, color: "foreground", font: "label-small" },
  } satisfies ComponentFigma;
}

/** Lightbox `2062:13849` at 1440x900 (EXP-066): boxes, and the top-left offsets of each part. */
export const lightboxFigma = {
  root: { width: 1440, height: 900, background: "foreground", radius: 0 },
  counter: { color: "background", font: "label-nav" },
  close: {
    width: 40,
    height: 40,
    radius: 9999,
    background: "background",
    border: { width: 1, color: "background" },
  },
  photo: { width: 960, height: 640, radius: 12 },
  arrow: {
    width: 48,
    height: 48,
    radius: 9999,
    background: "background",
    border: { width: 1, color: "background" },
  },
  caption: { color: "background", font: "label-strong" },
  meta: { color: "background", font: "label-nav" },
  hint: { color: "background", font: "label-small" },
  thumb: { width: 72, height: 48, radius: 6 },
  thumbCurrent: { width: 72, height: 48, radius: 6, border: { width: 2, color: "background" } },
} satisfies ComponentFigma;

export const lightboxOffsets = {
  counter: { x: 40, y: 32 },
  close: { x: 1360, y: 22 },
  photo: { x: 240, y: 84 },
  prev: { x: 120, y: 380 },
  next: { x: 1272, y: 380 },
  caption: { x: 240, y: 740 },
  meta: { x: 240, y: 764 },
  thumbs: { x: 444, y: 820 },
} as const;
