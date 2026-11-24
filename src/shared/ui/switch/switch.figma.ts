// Figma Switch `74:653` (State=On `74:649`, State=Off `74:651`), hosted get_design_context, get_variable_defs
// and the node SVG assets (2026-11-25). Both nodes are a 36x20 track (radius-full) with a 16px thumb
// (Shadow/xs, `0 1px 2px rgba(0,0,0,.08)`), padding space-0-5 (2px). On: track `brand`, no stroke, thumb
// `background` (white) at x = 18, y = 2. Off: track `muted`, 1px `input` stroke, thumb `input` at x = 3, y = 2.
// The exported PNGs are 36x21 (1px of thumb shadow bleed below the track). The node has no label.
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const switchFigma = {
  on: { width: 36, height: 20, radius: 9999, background: "brand" },
  off: {
    width: 36,
    height: 20,
    radius: 9999,
    background: "muted",
    border: { width: 1, color: "input" },
  },
  thumbOn: { width: 16, height: 16, radius: 9999, background: "background", shadow: "xs" },
  thumbOff: { width: 16, height: 16, radius: 9999, background: "input", shadow: "xs" },
  label: { font: "body-small", lineHeight: 22, color: "foreground" },
} satisfies ComponentFigma;

/** Thumb box origin in the 36x20 track (px), from the node SVGs: circle cx 26 / 11, cy 10, r 8. */
export const switchThumbOrigin = { on: { x: 18, y: 2 }, off: { x: 3, y: 2 } };
