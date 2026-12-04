// Figma Admin / Mobile App Bar `107:4776`: Root `107:4750` (56px bar, 390 wide), Detail `107:4763` (56px bar).
import type { ComponentFigma } from "@/shared/lib/figma-types";

const rootBar: ComponentFigma[string] = {
  width: 390,
  height: 56,
  border: { width: [0, 0, 1, 0], color: "border" },
  background: "background",
};

export const mobileAppBarFigma = {
  root: rootBar,
  detail: rootBar,
  rootTitle: {
    font: "heading-admin-page",
    color: "foreground",
  },
  detailTitle: {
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

