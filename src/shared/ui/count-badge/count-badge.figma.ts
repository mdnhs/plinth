// Figma Badge / Count `115:793` (Tone=Brand `115:789`, Tone=Neutral `115:791`, both 20x18 with one digit),
// hosted get_design_context and get_metadata (2026-11-25). Pill (radius-full), min width 18, padding 1 / 6,
// Label/Badge (12 Bold, 16 line). Brand: `success-strong` fill, `primary-foreground` text. Neutral: `muted`
// fill, `muted-foreground` text.
import type { ComponentFigma } from "@/shared/lib/figma-types";

const base: ComponentFigma[string] = {
  width: 20,
  height: 18,
  padding: [1, 6, 1, 6],
  radius: 9999,
  border: { width: 0, color: "border" },
  font: "label-badge",
  lineHeight: 16,
};

export const countBadgeFigma = {
  brand: { ...base, background: "success-strong", color: "primary-foreground" },
  neutral: { ...base, background: "muted", color: "muted-foreground" },
} satisfies ComponentFigma;
