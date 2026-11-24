// Figma Avatar `115:848`, hosted get_design_context and get_metadata (2026-11-25). Circles (radius-full) of
// 24 / 32 / 40 / 48, no border. Image (`115:836` 24, `115:837` 32, `115:838` 40, `115:839` 48): the picture
// fills the circle, object-fit cover. Initials (`115:840` 24, `115:842` 32, `115:844` 40, `115:846` 48):
// `brand-muted` fill, `foreground` text centred; Label/Badge Small (11 Bold) at 24, Label/Badge (12 Bold)
// at 32, Label/Strong (14 SemiBold) at 40 and 48. The nodes do not use the Display/Initials styles.
import type { ComponentFigma } from "@/shared/lib/figma-types";

const circle = (size: number): ComponentFigma[string] => ({
  width: size,
  height: size,
  radius: 9999,
  border: { width: 0, color: "border" },
});

export const avatarFigma = {
  image24: { ...circle(24), background: "transparent" },
  image32: { ...circle(32), background: "transparent" },
  image40: { ...circle(40), background: "transparent" },
  image48: { ...circle(48), background: "transparent" },
  picture24: { width: 24, height: 24, radius: 9999 },
  picture32: { width: 32, height: 32, radius: 9999 },
  picture40: { width: 40, height: 40, radius: 9999 },
  picture48: { width: 48, height: 48, radius: 9999 },
  initials24: {
    ...circle(24),
    background: "brand-muted",
    color: "foreground",
    font: "label-badge-small",
  },
  initials32: {
    ...circle(32),
    background: "brand-muted",
    color: "foreground",
    font: "label-badge",
  },
  initials40: {
    ...circle(40),
    background: "brand-muted",
    color: "foreground",
    font: "label-strong",
  },
  initials48: {
    ...circle(48),
    background: "brand-muted",
    color: "foreground",
    font: "label-strong",
  },
} satisfies ComponentFigma;
