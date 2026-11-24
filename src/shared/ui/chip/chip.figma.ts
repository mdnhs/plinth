// Figma Chip `87:725` (77x26 with "Next.js"), hosted get_design_context + get_metadata (2026-11-25):
// muted fill, radius sm (6), padding 4 / 6 / 4 / 10, gap 4, Label/Small 13 Medium (18 line, label box
// 43 wide), Remove icon 14x14 at x = 57. The Figma text box width is whole pixels (43); Chrome's
// is fractional, so the baseline fixture pins the label's min width (docs/figma-issues.md).
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const chipFigma = {
  chip: {
    width: 77,
    height: 26,
    padding: [4, 6, 4, 10],
    gap: 4,
    radius: 6,
    background: "muted",
    color: "foreground",
    font: "label-small",
    lineHeight: 18,
  },
  remove: { width: 14, height: 14, radius: 4 },
} satisfies ComponentFigma;
