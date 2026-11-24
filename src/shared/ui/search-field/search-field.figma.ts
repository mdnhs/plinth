// Figma Search Field `115:760` (280x36), hosted get_design_context + get_metadata (2026-11-25): fixed
// height 36, padding 8 / 12, gap 8, border `input`, background, radius md, 16px search-01 icon at
// x = 13, placeholder Body/Small 14/22 muted-foreground at x = 37 (a 22px line in the 18px content
// height: it overflows 2px each side, centred). The ⌘K shortcut is hidden in the node. There is no
// Focus node.
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const searchFieldFigma = {
  field: {
    width: 280,
    height: 36,
    padding: [8, 12, 8, 12],
    gap: 8,
    radius: 8,
    background: "background",
    border: { width: 1, color: "input" },
  },
  icon: { width: 16, height: 16, color: "foreground" },
  input: { height: 22, font: "body-small", lineHeight: 22, color: "foreground" },
} satisfies ComponentFigma;
