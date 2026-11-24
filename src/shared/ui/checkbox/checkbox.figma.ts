// Figma Checkbox `115:752` (Unchecked `115:737`, Checked `115:740`, Indeterminate `115:745`, Disabled
// `115:749`), hosted get_design_context + get_metadata (2026-11-25). Row 142x22: Box 18x18 at y = 2, gap
// space-2 (8), label Body/Small 14 / 22 (116 wide: whole pixels, Chrome's is fractional) at x = 26.
// Box radius xs (4). Unchecked and Disabled: 1.5px `input` border; Unchecked fill `background`, Disabled
// fill `muted`. Checked / Indeterminate: `primary` fill, no border; Checked has a 14px tick-02
// (stroke 1.5 `primary-foreground`), Indeterminate an 8x2 dash (radius 1, `primary-foreground`) at (5, 8).
// Labels: `foreground`, Disabled `muted-foreground`. No opacity is set on the Disabled node.
import type { ComponentFigma } from "@/shared/lib/figma-types";

const box = { width: 18, height: 18, radius: 4 } as const;

export const checkboxFigma = {
  row: { height: 22, gap: 8 },
  // The 1.5px `input` border is an inset shadow (Chrome renders a 1.5px CSS border as 1px): see e2e/support/inset-border.ts.
  unchecked: { ...box, background: "background" },
  checked: { ...box, background: "primary" },
  indeterminate: { ...box, background: "primary" },
  disabled: { ...box, background: "muted" },
  tick: { width: 14, height: 14, color: "primary-foreground" },
  dash: { width: 8, height: 2, radius: 1, background: "primary-foreground" },
  label: { height: 22, font: "body-small", lineHeight: 22, color: "foreground" },
  labelDisabled: { height: 22, font: "body-small", lineHeight: 22, color: "muted-foreground" },
} satisfies ComponentFigma;
