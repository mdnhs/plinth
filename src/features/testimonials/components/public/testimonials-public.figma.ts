// Figma values of the public Testimonials section, read with the hosted get_design_context (`125:345`) and
// get_metadata (`125:343`, `2019:1983`, `125:403`, `125:493`) on 2026-12-08. Rows (divider + header + content): 1920
// `125:328`/`125:331`/`125:343`, 1440 `2019:1979`/`2019:1980`/`2019:1983`, 768 `125:403`/`125:406`/`125:418`, 390
// `125:478`/`125:481`/`125:493`. Cards: 1920 `125:357`, `125:367` (the two-line role line `125:376`), `125:377`; 1440
// `2019:1988`, `2019:1997`, `2019:2006`; 768 row `140:165` (`125:432`, `125:442`) then `125:452` spanning it; 390
// `125:507`, `125:517`, `125:527`. Undrawn (strict only, nearest drawn look): a photo avatar (OD-227), an empty role
// line, a Bengali name and quote, one, two, four and five cards (OD-228).
import type { AvatarTint } from "@/shared/ui/avatar";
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
/** The quotes' width: 830 from 1440 (894 - 64), 704 at 768, 350 at 390. */
export const contentOf = (w: Width) => columnOf(w) - 2 * padX(w) - (w >= 1440 ? 2 : 0);
/** The drawn Quotes frame's height: 256 from 1440 (one row), 432 at 768 (232 + 16 + 184), 656 at 390 (3 x 208 + 32). */
const quotesOf = (w: Width) => (w >= 1440 ? 256 : w === 768 ? 432 : 656);

/** The home Testimonials section at one width (TST-061), with the drawn three cards (`e2e/fixtures/testimonials`). */
export function testimonialsSectionFigma(w: Width) {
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
      height: 32 + quotesOf(w) + 48,
      padding: [0, padX(w), 48, padX(w)],
      background: "background",
      ...sideBorder(w),
    },
    // `Content` with its 32 top padding holding `Quotes`.
    body: { width: contentOf(w), height: 32 + quotesOf(w), padding: [32, 0, 0, 0] },
    list: { width: contentOf(w), height: quotesOf(w), gap: 16 },
  } satisfies ComponentFigma;
}

/** One drawn card's box and its quote's height (lines x 24) at one width, by index. */
export const DRAWN_CARDS: Record<Width, { width: number; height: number; quote: number }[]> = {
  1920: [
    { width: 266, height: 256, quote: 120 },
    { width: 266, height: 256, quote: 96 },
    { width: 266, height: 256, quote: 96 },
  ],
  1440: [
    { width: 266, height: 256, quote: 120 },
    { width: 266, height: 256, quote: 96 },
    { width: 266, height: 256, quote: 96 },
  ],
  768: [
    { width: 344, height: 232, quote: 96 },
    { width: 344, height: 232, quote: 72 },
    { width: 704, height: 184, quote: 48 },
  ],
  390: [
    { width: 350, height: 208, quote: 72 },
    { width: 350, height: 208, quote: 72 },
    { width: 350, height: 208, quote: 72 },
  ],
};

/** The drawn role line wraps to two lines only on the second card at 1920 and 1440 (`125:376`). */
export const roleLinesOf = (w: Width, index: number) => (w >= 1440 && index === 1 ? 2 : 1);

/** The tint fill of the initials Avatar by display index (TST-009): `brand-muted`, `warning-subtle`, `muted`. */
export const TINT_FILL: Record<
  Exclude<AvatarTint, "blue">,
  "brand-muted" | "warning-subtle" | "muted"
> = {
  brand: "brand-muted",
  warning: "warning-subtle",
  muted: "muted",
};

/**
 * One card and its parts (TST-062): `background`, 1px `border`, radius xl 14, padding 20; Top gap 8 with 16 below;
 * the quote mark Display/Quote mark `border-strong` (30 high); the quote Body/Default `foreground-secondary`; the
 * author row gap 10 (40 high, 53 with a two-line role line); the 40px circle; Who gap 2: the name Label/Strong
 * `foreground` (19 high) over the role line Caption `muted-foreground` (16 a line).
 */
export function quoteCardFigma(
  card: { width: number; height?: number; quote?: number },
  roleLines: 0 | 1 | 2,
  fill: "brand-muted" | "warning-subtle" | "muted" | null,
) {
  const inner = card.width - 42;
  const who = roleLines === 0 ? 19 : 19 + 2 + 16 * roleLines;
  return {
    card: {
      width: card.width,
      ...(card.height ? { height: card.height } : {}),
      padding: [20, 20, 20, 20],
      radius: 14,
      border: { width: 1, color: "border" },
      background: "background",
    },
    top: { width: inner, padding: [0, 0, 16, 0], gap: 8 },
    mark: { height: 30, color: "border-strong", font: "display-quote" },
    quote: {
      width: inner,
      ...(card.quote ? { height: card.quote } : {}),
      color: "foreground-secondary",
      font: "body-default",
    },
    author: { width: inner, height: Math.max(40, who), gap: 10 },
    avatar: {
      width: 40,
      height: 40,
      radius: 9999,
      ...(fill ? { background: fill, color: "foreground", font: "label-strong" } : {}),
    },
    who: { width: inner - 50, height: who, gap: 2 },
    // Figma rounds the auto (`normal`) line boxes to 19 and 16 a line; the card pins them (Chrome's normal differs).
    name: { height: 19, color: "foreground", font: "label-strong", lineHeight: 19 },
    role: {
      width: inner - 50,
      height: 16 * Math.max(roleLines, 1),
      color: "muted-foreground",
      font: "caption",
      lineHeight: 16,
    },
  } satisfies ComponentFigma;
}

/**
 * Undrawn counts (TST-063, OD-228): the card widths per width and count. One card fills the content; at 768 an odd
 * last card spans both columns; from 1440 rows of three, left-aligned, 16 apart.
 */
export function countWidths(w: Width, count: number): number[] {
  const content = contentOf(w);
  if (count === 1) return [content];
  if (w === 390) return Array(count).fill(content);
  if (w === 768)
    return Array.from({ length: count }, (_, i) =>
      i === count - 1 && count % 2 === 1 ? content : (content - 16) / 2,
    );
  return Array(count).fill((content - 32) / 3);
}
