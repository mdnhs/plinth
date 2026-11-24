// Figma Empty State `87:904` (520x283), read with hosted get_design_context and get_variable_defs
// (2026-11-25): no fill, padding 48/24 (space-12 / space-6), gap 12, items centred. Icon wrap 48x48 `muted`,
// radius xl (14), padding 12, 24px inbox icon in `foreground`. Title Heading/H4 (16 SemiBold, a 19px line
// box in Figma: 133x19 "No messages yet"), `foreground`, centred. Body Body/Small (14/22) in
// `foreground-secondary`, centred, 472 wide (two lines, 44). Action: the Outline Button with a leading
// copy-01 icon "Copy portfolio link" (169x40).
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const emptyStateFigma = {
  root: {
    width: 520,
    height: 283,
    padding: [48, 24, 48, 24],
    gap: 12,
    radius: 0,
    background: "transparent",
    border: { width: 0, color: "border" },
  },
  iconWrap: {
    width: 48,
    height: 48,
    padding: [12, 12, 12, 12],
    radius: 14,
    background: "muted",
    color: "foreground",
    border: { width: 0, color: "border" },
  },
  title: { height: 19, font: "heading-h4", lineHeight: 19, color: "foreground", radius: 0 },
  description: {
    width: 472,
    height: 44,
    font: "body-small",
    color: "foreground-secondary",
    radius: 0,
  },
  action: {
    width: 169,
    height: 40,
    padding: [10, 16, 10, 16],
    gap: 8,
    radius: 8,
    background: "background",
    border: { width: 1, color: "input" },
    color: "foreground",
    font: "label-small",
  },
} satisfies ComponentFigma;

/** Figma's whole-pixel title box ("No messages yet"); Chrome's natural width is fractional. */
export const emptyStateTitleWidth = 133;
