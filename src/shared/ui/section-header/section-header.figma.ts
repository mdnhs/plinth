// Figma Section Header `55:275` (894x110), read with hosted get_design_context + get_metadata (2026-11-25).
// Padding 24/32, background, Text block gap 4. Title Heading/H2 foreground (36 high), suffix
// Label/Default muted-foreground (hidden in the variant), Subtitle Body/Small foreground-secondary (22 high).
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const sectionHeaderFigma = {
  root: {
    width: 894,
    height: 110,
    padding: [24, 32, 24, 32],
    radius: 0,
    background: "background",
  },
  title: { height: 36, color: "foreground", font: "heading-h2" },
  suffix: { color: "muted-foreground", font: "label-default" },
  subtitle: { height: 22, color: "foreground-secondary", font: "body-small" },
  /** Action 55:279: Label/Strong foreground text + 16px icon, gap 4, 19 high (hidden in the variant). */
  action: {
    height: 19,
    gap: 4,
    background: "transparent",
    color: "foreground",
    font: "label-strong",
    radius: 0,
  },
} satisfies ComponentFigma;
