// Figma Text Link `64:1542`, read with hosted get_design_context + get_metadata (2026-11-25).
// Default 64:1530 100x19, Hover 64:1534 100x19, Focus 64:1538 102x21 (1px border, radius-xs).
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const textLinkFigma = {
  default: {
    width: 100,
    height: 19,
    padding: [0, 0, 0, 0],
    gap: 4,
    radius: 0,
    background: "transparent",
    color: "foreground",
    font: "label-strong",
  },
  hover: {
    width: 100,
    height: 19,
    padding: [0, 0, 0, 0],
    gap: 4,
    radius: 0,
    background: "transparent",
    color: "brand-foreground",
    font: "label-strong",
  },
  focus: {
    width: 102,
    height: 21,
    padding: [0, 0, 0, 0],
    gap: 4,
    radius: 4,
    border: { width: 1, color: "ring" },
    background: "transparent",
    color: "brand-foreground",
    font: "label-strong",
  },
} satisfies ComponentFigma;
