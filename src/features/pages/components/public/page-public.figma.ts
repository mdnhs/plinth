// Figma values of the About, Privacy and Terms rows, read with the hosted get_design_context + get_metadata
// (2026-12-08): About header / body 1920 `2022:1757` / `2022:1768` (back link `2022:1759`, title `2022:1761`, lead
// `2022:1762`, rich text `2022:1770`, actions `2022:1776`: Download resume `2022:1777`, Contact me `2022:1778`), 1440
// `2022:3069` / `2022:3080`, 768 `2022:4375` / `2022:4386`, 390 `2022:5633` / `2022:5644`; Privacy 1920 `2022:2072` /
// `2022:2083` (meta `2022:2075`, rich text `2022:2085`), 768 `2022:4686` / `2022:4697`, 390 `2022:5944` / `2022:5955`;
// Terms 1920 `2022:2154` / `2022:2165` (rich text `2022:2167`), 768 `2022:4768` / `2022:4779`, 390 `2022:6026` /
// `2022:6037`. Undrawn (strict only): Dark and the violet accent (OD-221), About without resume / body / sections,
// a legal page without intro, h3, ordered lists, links, inline code and long URLs.
import type { ComponentFigma } from "@/shared/lib/figma-types";
import type { Width } from "./site-footer.figma";

export type PublicPageKey = "about" | "privacy" | "terms";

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

/** The drawn row heights (metadata): the header and the body of each page at each width. */
export function pageRowHeights(key: PublicPageKey, w: Width) {
  if (key === "about")
    return {
      header: w === 390 ? 244 : 200,
      body: w === 390 ? 402 : w === 768 ? 330 : 282,
    };
  return { header: w === 390 ? 222 : 234, body: w === 390 ? 584 : 464 };
}

/** The page header and body rows of one page at one width (PGS-080, PGS-082, PGS-090, PGS-092). */
export function pagePublicFigma(key: PublicPageKey, w: Width) {
  const heights = pageRowHeights(key, w);
  const mobile = w === 390;
  return {
    headerRow: { width: w, height: heights.header },
    headerInner: {
      width: columnOf(w),
      height: heights.header,
      padding: [40, padX(w), 32, padX(w)],
      gap: 18,
      background: "background",
      radius: 0,
      ...sideBorder(w),
    },
    // "← Home" and "Last updated · …": Mono/Small with Figma's 16px text box.
    homeLink: {
      height: 16,
      color: "muted-foreground",
      font: "mono-small",
      lineHeight: 16,
      radius: 4,
    },
    lastUpdated: { height: 16, color: "muted-foreground", font: "mono-small", lineHeight: 16 },
    title: {
      height: mobile ? 36 : 48,
      color: "foreground",
      font: mobile ? "heading-h2" : "heading-h1",
    },
    intro: { color: "foreground-secondary", font: "body-large", lineHeight: 28 },
    divider: { width: w, height: 24 },
    bodyRow: { width: w, height: heights.body },
    bodyInner: {
      width: columnOf(w),
      height: heights.body,
      padding: [40, padX(w), 48, padX(w)],
      gap: 18,
      background: "background",
      radius: 0,
      ...sideBorder(w),
    },
    richText: { width: w >= 1440 ? 830 : w - 2 * padX(w), gap: 16 },
    // Heading/H3 has an auto line height; Figma sets its text box to 24 (the page variant pins it, as `article`).
    h2: { height: 24, color: "foreground", font: "heading-h3", lineHeight: 24 },
    paragraph: { color: "foreground-secondary", font: "body-default", lineHeight: 24 },
    list: { color: "foreground-secondary", font: "body-default", padding: [0, 0, 0, 22.5] },
    actions: { height: 48, padding: [8, 0, 0, 0], gap: 8 },
    // "Download resume" (Outline, the layer "Button / Copy link"): 168 x 40, padding 10 / 16, gap 8, radius 8.
    // Its 168 width hugs the Manrope label, which Chrome sets 0.8px narrower (as the navbar buttons, PRO-048): the width
    // is checked within 1px by the spec (RESUME_WIDTH); padding, height and gap exactly.
    resume: {
      height: 40,
      padding: [10, 16, 10, 16],
      gap: 8,
      radius: 8,
      background: "background",
      border: { width: 1, color: "input" },
      color: "foreground",
      font: "label-small",
    },
  } satisfies ComponentFigma;
}

/** Offsets in the header column (metadata): the back link, the last-updated line, the title and the lead. */
export function headerOffsets(key: PublicPageKey, w: Width) {
  const mobile = w === 390;
  if (key === "about") return { home: 40, title: 74, intro: mobile ? 128 : 140 };
  return { home: 40, lastUpdated: 74, title: 108, intro: mobile ? 162 : 174 };
}

/** The drawn rich text blocks (metadata): the top of each block in the rich text column. */
export function bodyBlockTops(key: PublicPageKey, w: Width): number[] {
  if (key === "about") return w === 390 ? [0, 40, 176] : w === 768 ? [0, 40, 128] : [0, 40, 104];
  return w === 390 ? [0, 40, 104, 144, 280, 320, 408, 448] : [0, 40, 80, 120, 208, 248, 312, 352];
}

/** The top of the About actions in the body column (metadata `2022:1776`, `2022:4394`, `2022:5652`). */
export function aboutActionsTop(w: Width) {
  return w === 390 ? 306 : w === 768 ? 234 : 186;
}

/** The drawn width of "Download resume" (`2022:1777`). */
export const RESUME_WIDTH = 168;
