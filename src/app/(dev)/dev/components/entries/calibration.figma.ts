// TEMPORARY (DSN-010): Figma values of the two calibration subjects. Button: `59:366`
// (Variant=Primary, State=Default); Input: `87:661` (State=Default). Read with `pnpm figma:node`
// (get_metadata + get_variable_defs). The Button entry is rendered by the real Button since Task 8; removed with the calibration entry by Task 10.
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
  input: { width: 320, height: 90, gap: 6 },
  "input-box": {
    width: 320,
    height: 44,
    // Figma puts the value 13px in: 1px border + 12px padding.
    padding: [10, 12, 10, 12],
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
    color: "foreground",
    font: "body-small",
  },
} satisfies ComponentFigma;
