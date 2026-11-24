// TEMPORARY (DSN-010): Figma values of the calibration Button `59:366` (Variant=Primary, State=Default).
// The Input subject is now the real Input, whose values are in src/shared/ui/input/input.figma.ts.
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const calibrationFigma = {
  button: {
    width: 98,
    height: 38,
    padding: [10, 16, 10, 16],
    gap: 8,
    radius: 8,
    background: "primary",
    color: "primary-foreground",
    font: "label-small",
    opacity: 1,
  },
} satisfies ComponentFigma;
