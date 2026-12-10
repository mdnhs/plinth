// Figma Blog Post Row `60:377`, read with hosted get_design_context + get_metadata (2026-11-25).
// Default 41:236 830x115: 1px bottom border (`border`), padding 20 vertical, gap 24; Stack gap 6: Meta
// (Mono/Small muted-foreground, 16 high), Title (Heading/H3 foreground, 24), Excerpt (Body/Small
// muted-foreground, 22); a 20px arrow. Hover 60:370: bg muted, padding 20/12, title underlined, Stack
// pr 228, Thumbnail 208x139 (radius xl, 1px border, Shadow/lg) rotated 3deg at 64px from the right edge.
// Stacked 65:2238 (the 390 home rows, hosted get_design_context 2026-12-07): 350x161, the same parts and
// spacing; title (2 lines, 48) and excerpt (2 lines, 44) wrap and end with an ellipsis, the arrow centred.
// The bottom-only border is asserted separately in the spec (the strict layer checks all four sides).
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const blogPostRowFigma = {
  default: { width: 830, height: 115, padding: [20, 0, 20, 0], gap: 24, background: "transparent" },
  hover: { width: 830, height: 115, padding: [20, 12, 20, 12], gap: 24, background: "muted" },
  stacked: { width: 350, height: 161, padding: [20, 0, 20, 0], gap: 24, background: "transparent" },
  stackedTitle: { width: 306, height: 48, color: "foreground", font: "heading-h3" },
  stackedExcerpt: { width: 306, height: 44, color: "muted-foreground", font: "body-small" },
  meta: { color: "muted-foreground", font: "mono-small" },
  title: { color: "foreground", font: "heading-h3" },
  excerpt: { color: "muted-foreground", font: "body-small" },
  thumbnail: {
    width: 208,
    height: 139,
    radius: 14,
    border: { width: 1, color: "border" },
    shadow: "lg",
  },
} satisfies ComponentFigma;
