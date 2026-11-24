// Figma Menu Item `116:759` (Default `116:740`, Hover `116:746`, Destructive `116:752`; each 200x34), read with
// hosted get_design_context, get_metadata and get_variable_defs (2026-11-25): padding 8/10 (space-2 /
// space-2-5), gap 10 (space-2-5), radius sm (6), no border. Icon 16x16 at (10, 9), pencil-edit-02 in every
// state (`foreground`; Destructive `destructive`). Label Label/Small (13 Medium), 154x18 at (36, 8),
// `foreground` (Destructive `destructive`). Hover fill `muted`; Default and Destructive have no fill (the
// renders are on white). Shortcut text (Caption `muted-foreground` "⌘E") is hidden in every state.
import type { ComponentFigma } from "@/shared/lib/figma-types";

const row: ComponentFigma[string] = {
  width: 200,
  height: 34,
  padding: [8, 10, 8, 10],
  gap: 10,
  radius: 6,
  border: { width: 0, color: "border" },
};

export const menuItemFigma = {
  default: { ...row, background: "transparent", color: "foreground" },
  hover: { ...row, background: "muted", color: "foreground" },
  destructive: { ...row, background: "transparent", color: "destructive" },
  label: { width: 154, height: 18, font: "label-small", lineHeight: 18, radius: 0 },
} satisfies ComponentFigma;

/** Icon and label boxes relative to the row (Figma metadata of 116:752). */
export const menuItemLayout = { icon: [10, 9, 16, 16], label: [36, 8, 154, 18] } as const;
