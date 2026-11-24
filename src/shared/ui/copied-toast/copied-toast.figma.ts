// Figma Toast / Copied `59:459` (216x46), read with hosted get_design_context (2026-11-25): primary
// surface, Shadow/lg, padding 12/18/12/14, gap 10, radius lg (10); Check 59:460 22px circle accent-500
// (= brand) with a 14px tick coloured var(--background) (get_variable_defs 59:460); text Label/Small primary-foreground. The render (288x118) includes the shadow.
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const copiedToastFigma = {
  root: {
    width: 216,
    height: 46,
    padding: [12, 18, 12, 14],
    gap: 10,
    radius: 10,
    background: "primary",
    color: "primary-foreground",
    font: "label-small",
    shadow: "lg",
  },
  check: { width: 22, height: 22, radius: 9999, background: "brand", color: "background" },
} satisfies ComponentFigma;
