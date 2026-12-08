// Figma Badge / Status `74:679` (Published `74:667` 86x22, Draft `74:670` 59x22, Hidden `74:673` 70x22,
// New `74:676` 55x22), hosted get_design_context, get_metadata and the dot SVG assets (2026-11-25).
// Pill (radius-full), padding 3 / 10 / 3 / 8, gap 6, Dot 6x6 (circle), Label/XSmall (12 Medium, 16 line box).
// Published and New: `success-subtle` fill, `brand-foreground` text, dot #22C55E (= `success`).
// Draft and Hidden: `muted` fill, `muted-foreground` text, dot #63636B (= `muted-foreground`).
// New is drawn exactly like Published (docs/figma-issues.md).
import type { ComponentFigma } from "@/shared/lib/figma-types";

const base: ComponentFigma[string] = {
  height: 22,
  padding: [3, 10, 3, 8],
  gap: 6,
  radius: 9999,
  border: { width: 0, color: "border" },
  font: "label-xsmall",
  lineHeight: 16,
};

export const statusBadgeFigma = {
  published: { ...base, width: 86, background: "success-subtle", color: "brand-foreground" },
  draft: { ...base, width: 59, background: "muted", color: "muted-foreground" },
  hidden: { ...base, width: 70, background: "muted", color: "muted-foreground" },
  new: { ...base, width: 55, background: "success-subtle", color: "brand-foreground" },
  // Undrawn (OD-197): the nearest drawn look (the Draft pill: same box, padding, font) in the info tone,
  // which has no Figma colour: the amber status tokens. No width (the label is not drawn).
  scheduled: { ...base, background: "warning-subtle", color: "warning-foreground" },
  dotSuccess: { width: 6, height: 6, radius: 9999, background: "success" },
  dotMuted: { width: 6, height: 6, radius: 9999, background: "muted-foreground" },
  dotWarning: { width: 6, height: 6, radius: 9999, background: "warning" },
} satisfies ComponentFigma;
