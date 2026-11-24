// Figma Radio `115:759` (Unchecked `115:753`, Checked `115:756`), hosted get_design_context +
// get_metadata + node SVG assets (2026-11-25). Row 74x22: Circle 18x18 at y = 2, gap space-2 (8), label
// "Degree" Body/Small 14 / 22 `foreground` (48 wide, whole pixels) at x = 26. Unchecked: `background`
// fill, 1.5px `input` stroke inside the 18px box (circle r 8.25; drawn as an inset shadow, so asserted separately: see e2e/support/inset-border.ts). Checked: the stroke is 5px `primary`
// (circle r 6.5, stroke 5) around a `background` centre (8px); implemented as a `primary` disc with an 8px dot. No Disabled node.
import type { ComponentFigma } from "@/shared/lib/figma-types";

const circle = { width: 18, height: 18, radius: 9999 } as const;

export const radioFigma = {
  row: { height: 22, gap: 8 },
  unchecked: { ...circle, background: "background" },
  checked: { ...circle, background: "primary" },
  dot: { width: 8, height: 8, radius: 9999, background: "background" },
  label: { height: 22, font: "body-small", lineHeight: 22, color: "foreground" },
} satisfies ComponentFigma;
