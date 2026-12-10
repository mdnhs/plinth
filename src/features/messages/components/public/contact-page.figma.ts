// Figma values of the public Contact page (MSG-081), read with the hosted get_metadata (2026-12-08): 1920 `2022:1601`,
// 1440 `2022:2913`, 768 `2022:4219`, 390 `2022:5477`. Header row 200 at 1440 (back link 16, title 48, lead 28, gaps
// 18, padding 40/32); the content row equals the home section (`lets-talk-public.figma.ts`); body row 40/48.
import type { ComponentFigma } from "@/shared/lib/figma-types";
import type { Width } from "./lets-talk-public.figma";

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

/** The Contact page rows at one width (MSG-081, `2022:1601`, `2022:2913`, `2022:4219`, `2022:5477`). */
export function contactPageFigma(w: Width) {
  const col = columnOf(w);
  return {
    headerInner: {
      width: col,
      padding: [40, padX(w), 32, padX(w)],
      gap: 18,
      background: "background",
      ...sideBorder(w),
    },
    // radius xs 4: only the focus ring's corners (the link has no fill).
    back: { height: 16, radius: 4, color: "muted-foreground", font: "mono-small" },
    // 390: Heading/H2 (30 on a 36 line, `2022:5496`); from 768 Heading/H1.
    title: { color: "foreground", font: w === 390 ? "heading-h2" : "heading-h1" },
    intro: { color: "foreground-secondary", font: "body-large" },
    bodyInner: {
      width: col,
      padding: [40, padX(w), 48, padX(w)],
      background: "background",
      ...sideBorder(w),
    },
  } satisfies ComponentFigma;
}
