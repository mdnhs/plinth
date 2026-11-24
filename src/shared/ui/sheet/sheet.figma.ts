// Figma Overlay / Menu sheet `2025:1981` (390x844, page 07 Mobile 390), read with hosted get_design_context
// and get_metadata (2026-11-25). Only the container is the Sheet's (its header, nav and footer are Task 14's):
// "Sheet (side=right)" `2025:1983` 312x844 at (78, 0): `background`, a 1px `border` on the left edge only,
// Shadow/sheet (-8 0 40 0 #0000002E), no radius, no padding, clipped, a column. "Scrim (tap to close)"
// `2025:1982` 390x844: rgba(0, 0, 0, 0.45) with no variable bound; implemented as the `overlay` token at 45%
// layer opacity (controller ruling, as for the Dialog; docs/figma-issues.md).
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const sheetFigma = {
  right: {
    width: 312,
    padding: [0, 0, 0, 0],
    radius: 0,
    border: { width: [0, 0, 0, 1], color: "border" },
    background: "background",
    shadow: "sheet",
  },
  overlay: { radius: 0, background: "overlay", opacity: 0.45 },
} satisfies ComponentFigma;

/** The Figma frame: the sheet's x and size inside the 390x844 screen. */
export const sheetRightLayout = { screen: [390, 844], sheet: [78, 0, 312, 844] } as const;
