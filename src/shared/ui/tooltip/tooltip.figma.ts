// Figma Tooltip `116:805` (82x33), read with hosted get_design_context, get_metadata and get_variable_defs
// (2026-11-25): Bubble 82x28 at (0, 0), fill `primary`, radius sm (6), padding 6/10 (space-1-5 /
// space-2-5), no border or shadow; Label "Copy email" Caption (12 Medium) `primary-foreground`, 62x16 at
// (10, 6). Arrow: a regular polygon (3 sides) in a 10x5 box, rotated 180° (points down), centred below the
// bubble: box (36, 28) to (46, 33); the triangle itself is 8.66x3.75 (from y 29.25), fill `primary` (#18181b
// in the exported SVG). The 82x33 render is on the canvas grey.
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const tooltipFigma = {
  bubble: {
    width: 82,
    height: 28,
    padding: [6, 10, 6, 10],
    radius: 6,
    border: { width: 0, color: "border" },
    background: "primary",
    color: "primary-foreground",
    font: "caption",
    lineHeight: 16,
  },
} satisfies ComponentFigma;

/** The arrow's 10x5 box relative to the bubble, and its triangle path (viewBox 0 0 10 5). */
export const tooltipArrow = { box: [36, 28, 10, 5], path: "M0.669873 1.25H9.330127L5 5Z" } as const;
