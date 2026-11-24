// Figma Skeleton Row `87:921` (760x64), read with hosted get_design_context and get_variable_defs
// (2026-11-25): no fill, padding 14/16 (space-3-5 / space-4), gap 16, items centred. Every shape is a
// `muted` rounded rectangle with radius sm (6): Thumb 48x36, Lines frame 496x30 (gap 8) with a 220x12 and a
// 140x10 bar, Badge 72x20, Meta 64x12. A static frame: the description ("Loading placeholder for list
// rows. Use 3-5 rows with fading opacity.") asks for no shimmer.
import type { ComponentFigma } from "@/shared/lib/figma-types";

const shape = { radius: 6, background: "muted", border: { width: 0, color: "border" } } as const;

export const skeletonRowFigma = {
  root: {
    width: 760,
    height: 64,
    padding: [14, 16, 14, 16],
    gap: 16,
    radius: 0,
    background: "transparent",
    border: { width: 0, color: "border" },
  },
  lines: { width: 496, height: 30, gap: 8, radius: 0, background: "transparent" },
  thumb: { width: 48, height: 36, ...shape },
  line1: { width: 220, height: 12, ...shape },
  line2: { width: 140, height: 10, ...shape },
  badge: { width: 72, height: 20, ...shape },
  meta: { width: 64, height: 12, ...shape },
} satisfies ComponentFigma;
