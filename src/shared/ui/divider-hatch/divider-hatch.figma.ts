// Figma Divider / Hatch `55:286` (1920x24), read from get_design_context and its SVG asset (2026-11-25).
// Fill tint #F4F4F5 (token muted), 1px diagonal lines (#D4D4D8, token border-strong) every 8px
// horizontally: each runs from (8k, 0) to (8k + 24, 24), i.e. 45 degrees, top-left to bottom-right.
// The Figma render (get_screenshot) also has a 1px #E4E4E7 (token border) row at the top and bottom
// that the SVG asset lacks; pixel rows 0 and 23 of the baseline confirm it.
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const dividerHatchFigma = {
  root: { width: 1920, height: 24, radius: 0, background: "muted" },
  rule: { height: 1, background: "border" },
} satisfies ComponentFigma;

/** Pattern: 8px horizontal spacing, 1px lines, colour token border-strong. */
export const dividerHatchPattern = { spacing: 8, strokeWidth: 1, stroke: "border-strong" } as const;
