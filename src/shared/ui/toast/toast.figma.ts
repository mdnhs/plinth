// Figma Toast `87:872` (Type=Success 87:838, Error 87:849, Info 87:861; each 360x65), read with hosted
// get_design_context, get_metadata and get_variable_defs (2026-11-25): `background`, 1px `border`, radius xl
// (14), Shadow/md, padding 14/16 (space-3-5 / space-4), gap 12, items-start. Icon 20px at (17, 15):
// Success checkmark-circle-02 `brand`, Error alert-circle `destructive`, Info inbox `foreground`. Stack
// (gap 2) 218 wide at (49, 15): Title Heading/H5 (Bricolage 14 SemiBold, -1%) 17 high `foreground`;
// Description Caption 16 high `muted-foreground`. Action "Undo" Label/Strong `foreground` 36x19 at (279, 15).
// Close cancel-01 16px `muted-foreground` at (327, 15). The frame 87:872 is filled `surface-subtle`, and
// stacks the toasts with a 16px gap inside 24px padding.
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const toastFigma = {
  root: {
    width: 360,
    height: 65,
    padding: [14, 16, 14, 16],
    gap: 12,
    radius: 14,
    border: { width: 1, color: "border" },
    background: "background",
    shadow: "md",
  },
  success: { width: 20, height: 20, radius: 0, color: "brand" },
  error: { width: 20, height: 20, radius: 0, color: "destructive" },
  info: { width: 20, height: 20, radius: 0, color: "foreground" },
  text: { width: 218, height: 35, gap: 2, radius: 0 },
  title: { width: 218, height: 17, lineHeight: 17, color: "foreground", radius: 0 },
  description: {
    width: 218,
    height: 16,
    font: "caption",
    lineHeight: 16,
    color: "muted-foreground",
    radius: 0,
  },
  action: {
    width: 36,
    height: 19,
    font: "label-strong",
    lineHeight: 19,
    color: "foreground",
    radius: 0,
    background: "transparent",
    padding: [0, 0, 0, 0],
  },
  close: {
    width: 16,
    height: 16,
    color: "muted-foreground",
    radius: 0,
    background: "transparent",
    padding: [0, 0, 0, 0],
  },
} satisfies ComponentFigma;

/** Child positions in the toast (Figma metadata of 87:838; the same in every Type). */
export const toastLayout = {
  icon: [17, 15],
  text: [49, 15],
  action: [279, 15],
  close: [327, 15],
} as const;

/** Heading/H5 is not a project text style; its computed values. */
export const toastTitleStyle = {
  fontSize: "14px",
  fontWeight: "600",
  letterSpacing: "-0.14px",
} as const;
