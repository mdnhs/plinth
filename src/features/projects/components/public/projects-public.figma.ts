// Figma values of the public Projects screens, read with the hosted get_design_context + get_metadata (2026-12-06).
// Home rows: 1920 `54:3718`/`54:3720`, 1440 `2019:1967`/`2019:1970`, 768 `65:3607`/`65:3610`, 390 `65:1711`/
// `65:1714`. Hover/dim `32:226`. List: 1920 `68:468`, 1440 `2019:2908`, 768 `73:1448`, 390 `68:1068`. Detail: 1920
// `62:873`, 1440 `2062:6242`, 768 `73:1006`, 390 `2062:6942`. Loading `2062:13855` (unit test only, PRJ-071).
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
const contentOf = (w: Width) => columnOf(w) - 2 * padX(w) - (w >= 1440 ? 2 : 0);
/** Card width: two columns from 768 (gap 14), one at 390 (`2019:1975` 408, `65:3615` 345, `65:1719` 350). */
const cardWidthOf = (w: Width) => (w === 390 ? contentOf(w) : (contentOf(w) - 14) / 2);
/** Four cards of 472 (two lines of summary), 14 apart: two rows from 768, four at 390. */
const gridHeightOf = (w: Width) => (w === 390 ? 4 * 472 + 3 * 14 : 2 * 472 + 14);

/** The Project Card inside a public grid (`2019:1975`; the component `32:115` at its grid width). */
export function cardFigma(w: Width) {
  const width = cardWidthOf(w);
  const card = {
    width,
    height: 472,
    padding: [8, 8, 16, 8] as [number, number, number, number],
    gap: 14,
    radius: 14,
    background: "card" as const,
  };
  return {
    card: { ...card, border: { width: 1, color: "border" } },
    cardHover: { ...card, border: { width: 1, color: "ring" }, shadow: "md" },
    media: { width: width - 18, height: 248, radius: 10, background: "muted" },
    mediaDimmed: { width: width - 18, height: 248, radius: 10, background: "muted", opacity: 0.45 },
    screenshot: {
      width: width - 18 - 54,
      height: 196,
      radius: 8,
      border: { width: 1, color: "border" },
      shadow: "md",
    },
    meta: { color: "muted-foreground", font: "mono-xsmall" },
    title: { color: "foreground", font: "heading-h3" },
    summary: { width: width - 38, height: 44, color: "muted-foreground", font: "body-small" },
    open: {
      width: 36,
      height: 36,
      radius: 9999,
      border: { width: 1, color: "border" },
      background: "background",
    },
    openHover: {
      width: 36,
      height: 36,
      radius: 9999,
      border: { width: 1, color: "border" },
      background: "primary",
    },
    impact: {
      height: 24,
      padding: [3, 10, 3, 8],
      gap: 6,
      radius: 9999,
      background: "brand-subtle",
    },
    impactText: { color: "brand-foreground", font: "label-small" },
    tag: {
      height: 26,
      padding: [4, 10, 4, 10],
      radius: 9999,
      border: { width: 1, color: "border" },
      background: "background",
      color: "foreground",
      font: "label-xsmall",
      lineHeight: 16,
    },
    more: {
      width: 34,
      height: 26,
      padding: [4, 10, 4, 10],
      radius: 9999,
      border: { width: 1, color: "border" },
      background: "background",
      color: "muted-foreground",
      font: "label-xsmall",
      lineHeight: 16,
    },
  } satisfies ComponentFigma;
}

/** The home Projects section at one width (PRJ-061). */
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
    // 390: Bricolage Bold 24 on a 29px line (no text style, as the Experience header): the spec checks the size.
    title:
      w === 390
        ? { color: "foreground", lineHeight: 29 }
        : { color: "foreground", font: "heading-h2" },
    subtitle: { color: "foreground-secondary", font: "body-small" },
    contentInner: {
      width: col,
      height: 32 + gridHeightOf(w) + 48,
      padding: [32, padX(w), 48, padX(w)],
      background: "background",
      ...sideBorder(w),
    },
    grid: { width: contentOf(w), height: gridHeightOf(w), gap: 14 },
  } satisfies ComponentFigma;
}

/** The `/projects` page at one width (PRJ-064): header row and grid row. */
export function listFigma(w: Width) {
  const col = columnOf(w);
  return {
    headerInner: {
      width: col,
      // 1440: 40 + 48 + 14 + 28 + 14 + 36 + 28; the intro takes 2 lines at 768 and 3 at 390 (Heading/H2 title).
      height: w === 390 ? 288 : w === 768 ? 236 : 208,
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
      // Figma's 12px auto line is 16 (28 = 16 + 2 x 6); Chrome's normal Manrope line is 16.4.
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
    gridInner: {
      width: col,
      height: 32 + gridHeightOf(w) + 14 + 16 + 48,
      padding: [32, padX(w), 48, padX(w)],
      background: "background",
      ...sideBorder(w),
    },
    grid: { width: contentOf(w), height: gridHeightOf(w), gap: 14 },
    count: { color: "muted-foreground", font: "mono-small" },
  } satisfies ComponentFigma;
}

/** The detail page at one width (PRJ-066). */
export function detailFigma(w: Width) {
  const col = columnOf(w);
  const content = contentOf(w);
  const large = (content - 12) / 2;
  const small = (content - 36) / 4;
  return {
    headerInner: {
      width: col,
      // 1440: 40 + 16 + 20 + 48 + 20 + 28 + 20 + 74 + 20 + 40 + 32; 768 a 2-line summary; 390 H2, 3 lines, stacked meta.
      height: w === 390 ? 506 : w === 768 ? 386 : 358,
      padding: [40, padX(w), 32, padX(w)],
      gap: 20,
      background: "background",
      ...sideBorder(w),
    },
    back: { color: "muted-foreground", font: "mono-small" },
    title: { color: "foreground", font: w === 390 ? "heading-h2" : "heading-h1" },
    summary: { color: "foreground-secondary", font: "body-large" },
    meta: {
      width: content,
      height: w === 390 ? 178 : 74,
      padding: [16, 0, 16, 0],
      border: { width: [1, 0, 1, 0], color: "border" },
    },
    metaItem: { width: w === 390 ? content : content / 3, height: 40, gap: 6 },
    metaKey: { color: "muted-foreground", font: "mono-eyebrow" },
    // The value box is 20 high in Figma (15px auto line); Chrome's normal Manrope line is 20.5.
    metaValue: { color: "foreground", font: "label-default", lineHeight: 20 },
    actions: { height: 40, gap: 8 },
    visit: {
      width: 108,
      height: 38,
      padding: [10, 16, 10, 16],
      radius: 8,
      background: "primary",
      color: "primary-foreground",
      font: "label-small",
    },
    // 134 wide in Figma, whose text box rounds "Next project" up to 70px (Chrome: 69.45); the height is exact.
    nextProject: {
      height: 40,
      padding: [10, 16, 10, 16],
      radius: 8,
      border: { width: 1, color: "input" },
      background: "background",
      color: "foreground",
      font: "label-small",
    },
    heroInner: {
      width: col,
      height: (w === 390 ? 220 : w === 768 ? 380 : 470) + 40,
      padding: [0, padX(w), 40, padX(w)],
      background: "background",
      ...sideBorder(w),
    },
    hero: {
      width: content,
      height: w === 390 ? 220 : w === 768 ? 380 : 470,
      radius: 14,
      border: { width: 1, color: "border" },
    },
    bodyInner: {
      width: col,
      height: w === 390 ? 749 : w === 768 ? 804 : 867,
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
    // `2019:3028`: Mono/Eyebrow on `background`, padding 5/10, radius full (the shared gallery chip).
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
