// Figma values of the public Tech Stack section, read with the hosted get_design_context + get_metadata (2026-12-07).
// Rows (divider + header + content): 1920 `55:352`/`54:3732`/`54:3734` (section `35:232`, groups `124:2605`), 1440
// `2019:2416`/`2019:2417`/`2019:2420` (section `2019:2422`, groups `2019:2424`), 768 `65:4020`/`65:4021`/`65:4024`
// (section `65:4026`, groups `124:2704`), 390 `65:2124`/`65:2125`/`65:2128` (section `65:2130`, groups `124:2803`).
// Pills: `Tech / Next.js` `2019:2428` (monogram), `Tech / React` `2019:2432` (logo), `Tech / REST APIs` `2019:2478`
// (three-character monogram, Mono/Nano). Undrawn (strict only, nearest drawn look, OD-175): names off, grayscale,
// the marquee line; the reduced-motion page with Auto-scroll on equals the drawn wrap.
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
/** The groups' width: 830 from 1440 (894 - 64), 704 at 768, 350 at 390. */
export const contentOf = (w: Width) => columnOf(w) - 2 * padX(w) - (w >= 1440 ? 2 : 0);
/** The pills' width: the content less the 150 label column and the 24 gap from 768; the full content at 390. */
export const tilesOf = (w: Width) => (w === 390 ? contentOf(w) : contentOf(w) - 174);
/** The drawn stack groups' height (Stack groups frame): 226 from 1440, 318 at 768, 410 at 390. */
const groupsOf = (w: Width) => (w >= 1440 ? 226 : w === 768 ? 318 : 410);

/** The home Tech Stack section at one width (TEC-061), with the drawn sample (`e2e/fixtures/tech-stack/public.ts`). */
export function techStackSectionFigma(w: Width) {
  const col = columnOf(w);
  return {
    headerRow: {
      width: w,
      // 390: the intro wraps to two lines (126 with the bottom rule).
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
    // 390: Bricolage Bold 24 on a 29px line (no text style, as the other home headers).
    title:
      w === 390
        ? { color: "foreground", lineHeight: 29 }
        : { color: "foreground", font: "heading-h2" },
    subtitle: { color: "foreground-secondary", font: "body-small" },
    contentInner: {
      width: col,
      height: 32 + groupsOf(w) + 48,
      padding: [0, padX(w), 48, padX(w)],
      background: "background",
      ...sideBorder(w),
    },
    // `Content` with its 32 top padding holding `Stack groups` (gap 16, 20 at 390).
    groups: {
      width: contentOf(w),
      height: 32 + groupsOf(w),
      padding: [32, 0, 0, 0],
      gap: w === 390 ? 20 : 16,
    },
  } satisfies ComponentFigma;
}

/** The group rows (TEC-061): the first one and a later one (the 1px rule and 16 above from 768). */
export function techGroupFigma(w: Width) {
  const narrow = w === 390;
  return {
    firstGroup: {
      width: contentOf(w),
      height: narrow ? 154 : 84,
      padding: [0, 0, 0, 0],
      gap: narrow ? 10 : 24,
    },
    laterGroup: {
      width: contentOf(w),
      height: narrow ? 108 : w === 768 ? 101 : 55,
      padding: narrow ? [0, 0, 0, 0] : [16, 0, 0, 0],
      gap: narrow ? 10 : 24,
      ...(narrow ? {} : { border: { width: [1, 0, 0, 0], color: "border" } }),
    },
    // Mono/Eyebrow on Figma's 14px line (Geist Mono `normal` is 14 in Chrome too).
    label: {
      ...(narrow ? {} : { width: 150 }),
      height: 14,
      color: "foreground-secondary",
      font: "mono-eyebrow",
    },
    tiles: { width: tilesOf(w), height: narrow ? 130 : 84, gap: 8 },
  } satisfies ComponentFigma;
}

/**
 * One pill (TEC-062): 38 high, padding 8/12/8/10, radius md 8, 1px `border`, `background`, gap 8; the 20px logo or
 * the 20px `primary` monogram tile (radius xs 4, Mono/Micro 9, Mono/Nano 7 for three characters); the label
 * Label/Small on an 18px line. The pill's width hugs its label (Chrome sets Manrope within a pixel of Figma), so the
 * width is not pinned here: the rows it wraps into are (`TECH_ROWS`).
 */
export const techPillFigma = {
  pill: {
    height: 38,
    padding: [8, 12, 8, 10],
    gap: 8,
    radius: 8,
    border: { width: 1, color: "border" },
    background: "background",
  },
  logo: { width: 20, height: 20, radius: 0 },
  monogram: {
    width: 20,
    height: 20,
    radius: 4,
    background: "primary",
    color: "primary-foreground",
    font: "mono-micro",
  },
  monogramNano: {
    width: 20,
    height: 20,
    radius: 4,
    background: "primary",
    color: "primary-foreground",
    font: "mono-nano",
  },
  label: { height: 18, color: "foreground", font: "label-small" },
} satisfies ComponentFigma;

/** The pill offsets inside a pill as drawn: the logo or tile at (11, 9), the label at (39, 10). */
export const techPillOffsets = { lead: { x: 11, y: 9 }, label: { x: 39, y: 10 } };

/** How many pills each drawn row holds, per group (Frontend, Backend & data, Tools & AI). */
export const TECH_ROWS: Record<Width, number[][]> = {
  1920: [[5, 2], [5], [6]],
  1440: [[5, 2], [5], [6]],
  768: [
    [4, 3],
    [4, 1],
    [5, 1],
  ],
  390: [
    [3, 2, 2],
    [3, 2],
    [3, 3],
  ],
};

/**
 * Undrawn (strict only, OD-175): names off (the pill is the 20px logo or tile with 8 all round: 38x38), the marquee
 * line (one line, the pills 8 apart, the copy after them).
 */
export const techUndrawnFigma = {
  namesOffPill: {
    width: 38,
    height: 38,
    padding: [8, 8, 8, 8],
    radius: 8,
    border: { width: 1, color: "border" },
    background: "background",
  },
  marqueeLine: { height: 38, gap: 8 },
} satisfies ComponentFigma;
