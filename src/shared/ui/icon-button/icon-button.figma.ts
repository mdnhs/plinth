// Figma Icon Button `59:458`, read with hosted get_design_context (2026-11-25). Border 1px input inside
// the box, radius md (8), background `background`. Hover accent, Pressed border, Focus ring border.
// Large 44 (59:442/446/450/454, icon 22), Medium 40 (114:7120..7132, icon 20), Small 32 (114:7136..7148, icon 16).
import type { ComponentFigma } from "@/shared/lib/figma-types";

const states = (size: number) =>
  ({
    default: {
      width: size,
      height: size,
      radius: 8,
      background: "background",
      border: { width: 1, color: "input" },
      color: "foreground",
    },
    hover: {
      width: size,
      height: size,
      radius: 8,
      background: "accent",
      border: { width: 1, color: "input" },
      color: "foreground",
    },
    focus: {
      width: size,
      height: size,
      radius: 8,
      background: "background",
      border: { width: 1, color: "ring" },
      color: "foreground",
    },
    pressed: {
      width: size,
      height: size,
      radius: 8,
      background: "border",
      border: { width: 1, color: "input" },
      color: "foreground",
    },
  }) as const;

export const iconButtonFigma = {
  lg: states(44),
  md: states(40),
  sm: states(32),
} as const satisfies Record<string, ComponentFigma>;

export const iconButtonIconSize = { lg: 22, md: 20, sm: 16 } as const;
