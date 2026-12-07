// Figma values of the public Education section, read with the hosted get_design_context + get_metadata (2026-12-07).
// Rows (divider + header + content): 1920 `55:355`/`54:3739`/`54:3741` (section `48:256`, card `48:263`), 1440
// `2019:2523`/`2019:2524`/`2019:2527` (section `2019:2529`, card `2019:2534`), 768 `65:4109`/`65:4110`/`65:4113`
// (section `65:4115`, card `65:4119`), 390 `65:2213`/`65:2214`/`65:2217` (section `65:2219`, card `65:2223`).
// Undrawn (strict only, nearest drawn look): the Course / Certificate item (OD-162), the initials tile (OD-173).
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
/** The list width: 830 from 1440 (894 - 64), 704 at 768, 350 at 390. */
const contentOf = (w: Width) => columnOf(w) - 2 * padX(w) - (w >= 1440 ? 2 : 0);
/** The logo frame: 56 with a 40 logo from 768, 48 with 35 at 390. */
const frameOf = (w: Width) => (w === 390 ? 48 : 56);
/** One sample item: 112 tall from 768 (one-line card), 184 at 390 (title and institution wrap, badge below). */
const itemHeightOf = (w: Width) => (w === 390 ? 184 : 112);

/** The home Education section at one width (EDU-061), with the sample entry. */
export function educationSectionFigma(w: Width) {
  const col = columnOf(w);
  return {
    headerRow: {
      width: w,
      height: w === 390 ? 104 : 111,
      border: { width: [0, 0, 1, 0], color: "border" },
    },
    headerInner: { width: col, background: "background", ...sideBorder(w) },
    sectionHeader: {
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
    subtitle: { color: "foreground-secondary", font: "body-small" },
    contentInner: {
      width: col,
      height: 32 + itemHeightOf(w) + 48,
      padding: [0, padX(w), 48, padX(w)],
      background: "background",
      ...sideBorder(w),
    },
    list: { width: contentOf(w), height: 32 + itemHeightOf(w), padding: [32, 0, 0, 0] },
  } satisfies ComponentFigma;
}

/** One Education item at one width (EDU-061, EDU-062): logo frame, card, heading block and years pill. */
export function educationItemFigma(w: Width) {
  const frame = frameOf(w);
  const cardWidth = contentOf(w) - frame - 16;
  return {
    item: { width: contentOf(w), height: itemHeightOf(w), gap: 16 },
    logo: {
      width: frame,
      height: frame,
      radius: 10,
      border: { width: 1, color: "border" },
      background: "background",
    },
    logoImage: { width: w === 390 ? 35 : 40, height: w === 390 ? 35 : 40, radius: 0 },
    card: {
      width: cardWidth,
      height: itemHeightOf(w),
      padding: [18, 20, 18, 20],
      radius: 10,
      border: { width: 1, color: "border" },
      background: "card",
    },
    heading: { height: w === 390 ? 120 : 74, gap: 6 },
    title: { height: w === 390 ? 48 : 24, color: "foreground", font: "heading-h3" },
    institution: { height: w === 390 ? 44 : 22, color: "foreground-secondary", font: "body-small" },
    // Caption on a 16px line (Figma rounds the 12px Manrope line box to 16; Chrome's `normal` gives 17).
    program: { height: 16, color: "foreground-secondary", font: "caption", lineHeight: 16 },
    // The pill hugs its text: Figma rounds the 11 mono glyphs to 80 (102 wide), Chrome lays them out at 79.2, so the
    // width is not pinned here (the offsets check its position within 1px).
    years: {
      height: 26,
      padding: [4, 10, 4, 10],
      radius: 9999,
      border: { width: 1, color: "border" },
      background: "secondary",
      color: "foreground",
      font: "mono-small",
      lineHeight: 16,
    },
  } satisfies ComponentFigma;
}

/** Offsets inside the item as drawn: card at x 72 (64 at 390); heading at 21/19; pill right-aligned or below. */
export function educationOffsets(w: Width) {
  const frame = frameOf(w);
  const cardWidth = contentOf(w) - frame - 16;
  return {
    card: { x: frame + 16, y: 0 },
    heading: { x: 21, y: 19 },
    // 390: under the heading (19 + 120); from 768: right-aligned (card - 1 - 20 - 102), centred (112 - 26) / 2.
    years: w === 390 ? { x: 21, y: 139 } : { x: cardWidth - 123, y: 43 },
    logoImage: w === 390 ? { x: 6.5, y: 6.5 } : { x: 8, y: 8 },
  };
}

/**
 * Undrawn (strict only): a Course or Certificate item (OD-162) is the same item with a 40 logo frame (28 logo) and the
 * title in Label/Strong; the initials tile (OD-173) fills the logo box on `primary`, radius 6.
 */
export function educationUndrawnFigma(w: Width) {
  const logoBox = w === 390 ? 35 : 40;
  return {
    smallLogo: {
      width: 40,
      height: 40,
      radius: 10,
      border: { width: 1, color: "border" },
      background: "background",
    },
    smallLogoImage: { width: 28, height: 28, radius: 0 },
    smallTitle: { color: "foreground", font: "label-strong" },
    initials: {
      width: logoBox,
      height: logoBox,
      radius: 6,
      background: "primary",
      color: "primary-foreground",
      font: w === 390 ? "display-initials-s" : "display-initials-m",
    },
  } satisfies ComponentFigma;
}
