// Figma Stat Card `85:689` (260x128), hosted get_design_context, get_metadata and the icon SVG (2026-11-25).
// `card` fill, 1px `border`, radius xl (14), padding 20, gap 8. Top row (218x18 at 21, 21; gap 8): Label
// Label/Small 13 (18 line, `muted-foreground`) and the 18px inbox icon (stroke #63636B = `muted-foreground`)
// at x = 200; Value Heading/H2 (30 Bricolage Bold, 36 line, `foreground`) at y = 47; Hint Caption (12, 16
// line, `muted-foreground`) at y = 91. The node has a "hint" and an "icon", no delta.
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const statCardFigma = {
  card: {
    width: 260,
    height: 128,
    padding: [20, 20, 20, 20],
    gap: 8,
    radius: 14,
    border: { width: 1, color: "border" },
    background: "card",
  },
  label: { height: 18, font: "label-small", lineHeight: 18, color: "muted-foreground" },
  value: { height: 36, font: "heading-h2", lineHeight: 36, color: "foreground" },
  hint: { height: 16, font: "caption", lineHeight: 16, color: "muted-foreground" },
  icon: { width: 18, height: 18, color: "muted-foreground" },
} satisfies ComponentFigma;
