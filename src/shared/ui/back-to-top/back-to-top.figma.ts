// Figma Back to Top `150:549`, read with hosted get_design_context, get_metadata and get_screenshot
// (2026-11-25): 83x78, the Tooltip 150:545 above the Button 150:547, gap 6, centred; the node clips.
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const backToTopFigma = {
  /** The fixed root is the button's box; the tooltip is positioned above it (Figma: column, gap 6). */
  root: { width: 44, height: 44 },
  /** Tooltip 150:545: `primary`, radius sm 6, padding 6/10, Caption `primary-foreground` 16px line. */
  tooltip: {
    width: 83,
    height: 28,
    padding: [6, 10, 6, 10],
    radius: 6,
    background: "primary",
    color: "primary-foreground",
    font: "caption",
    lineHeight: 16,
  },
  /** Button 150:547: 44x44 `background` circle, 1px `border`, Shadow/md, 20px arrow-up-01 `foreground`. */
  button: {
    width: 44,
    height: 44,
    radius: 9999,
    border: { width: 1, color: "border" },
    background: "background",
    color: "foreground",
    shadow: "md",
  },
} satisfies ComponentFigma;

/** In the 83x78 node: the tooltip at (0, 0), the button at (19.5, 34); the 20px icon at (12, 12) in the button. */
export const backToTopLayout = {
  tooltip: [0, 0],
  button: [19.5, 34],
  icon: [12, 12],
  iconSize: 20,
} as const;
/** Fixed offset from the viewport's bottom and right edges (no Figma value: space-6). */
export const backToTopOffset = 24;
