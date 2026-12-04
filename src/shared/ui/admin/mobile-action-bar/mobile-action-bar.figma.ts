// Figma Admin / Mobile Action Bar `107:4960`: Dirty `107:4910` (390x109), Saved `107:4935` (390x109).
import type { ComponentFigma } from "@/shared/lib/figma-types";

const root: ComponentFigma[string] = {
  width: 390,
  padding: [12, 16, 12, 16],
  gap: 10,
  radius: 0,
  border: { width: [1, 0, 0, 0], color: "border" },
  background: "background",
  shadow: "top",
};

export const mobileActionBarFigma = {
  dirty: root,
  saving: root,
  saved: root,
  statusText: {
    font: "caption",
    lineHeight: 16,
  },
} satisfies ComponentFigma;

