// Figma Segmented Control `115:788` (Active=1 `115:767`, Active=2 `115:774`, Active=3 `115:781`), hosted
// get_design_context + get_metadata + get_variable_defs (2026-11-25). Track 320x40, `muted`, radius lg
// (10), padding space-1 (4), gap space-0-5 (2). Options: 102.667 wide (flex), 30 high at y = 4, padding
// 6 / 12 (space-1-5, space-3), radius md (8), Label/Small 13 Medium with an 18px line (Figma's label box
// is 18 high; Chrome's `normal` is 17.76, so it is pinned). Active: `background` fill, Shadow/xs,
// `foreground` text; inactive: transparent, `muted-foreground`. No hover, focus or disabled node.
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const segmentedControlFigma = {
  track: { width: 320, height: 40, padding: [4, 4, 4, 4], gap: 2, radius: 10, background: "muted" },
  active: {
    width: 308 / 3,
    height: 30,
    padding: [6, 12, 6, 12],
    radius: 8,
    background: "background",
    shadow: "xs",
    color: "foreground",
    font: "label-small",
    lineHeight: 18,
  },
  inactive: {
    width: 308 / 3,
    height: 30,
    padding: [6, 12, 6, 12],
    radius: 8,
    background: "transparent",
    color: "muted-foreground",
    font: "label-small",
    lineHeight: 18,
  },
} satisfies ComponentFigma;
