// Figma Nav Link `39:235`, read with hosted get_design_context + get_metadata (2026-11-25).
// Default 39:231 49x44, Active 39:233 52x45, Hover 60:366 49x44, Focus 60:368 51x46 (1px border).
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const navLinkFigma = {
  default: {
    width: 49,
    height: 44,
    padding: [13, 12, 13, 12],
    radius: 8,
    background: "transparent",
    color: "muted-foreground",
    font: "label-small",
  },
  active: {
    width: 52,
    height: 45,
    padding: [13, 12, 13, 12],
    radius: 8,
    background: "transparent",
    color: "brand-foreground",
    font: "label-strong",
  },
  hover: {
    width: 49,
    height: 44,
    padding: [13, 12, 13, 12],
    radius: 8,
    background: "transparent",
    color: "foreground",
    font: "label-small",
  },
  focus: {
    width: 51,
    height: 46,
    padding: [13, 12, 13, 12],
    radius: 8,
    border: { width: 1, color: "ring" },
    background: "transparent",
    color: "foreground",
    font: "label-small",
  },
  /** Active indicator 155:9591: 4px bar, left/right 12px, top corners 4px, brand fill. */
  indicator: { height: 4, background: "brand" },
} satisfies ComponentFigma;
