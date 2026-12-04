// Figma Admin / Mobile App Bar `107:4776`: Root `107:4750`, Detail `107:4763`: below the 39px device status bar, the
// 56px Row (`107:4755`, `107:4768`) plus the symbol's 1px bottom stroke = a 57px bar, 390 wide.
import type { ComponentFigma } from "@/shared/lib/figma-types";

const rootBar: ComponentFigma[string] = {
  width: 390,
  height: 57,
  radius: 0,
  // Row `107:4755` / `107:4768`: padding 6/12/10/20 (root), 6/6/10/6 (detail), gap 4.
  border: { width: [0, 0, 1, 0], color: "border" },
  background: "background",
};

export const mobileAppBarFigma = {
  root: { ...rootBar, padding: [6, 12, 10, 20], gap: 4 },
  detail: { ...rootBar, padding: [6, 6, 10, 6], gap: 4 },
  rootTitle: {
    radius: 0,
    font: "heading-admin-page",
    color: "foreground",
  },
  detailTitle: {
    radius: 0,
    font: "heading-h4",
    color: "foreground",
    lineHeight: 19,
  },
  actionButton: {
    width: 40,
    height: 40,
    radius: 9999,
  },
} satisfies ComponentFigma;

