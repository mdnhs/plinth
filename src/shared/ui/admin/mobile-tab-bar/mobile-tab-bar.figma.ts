// Figma Admin / Mobile Tab Bar `107:4909`: 4 tabs, 66px nav bar height, 58x30 active brand-muted pill.
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const mobileTabBarFigma = {
  root: {
    width: 390,
    border: { width: [1, 0, 0, 0], color: "border" },
    background: "background",
  },
  nav: {
    height: 66,
    padding: [8, 8, 4, 8],
  },
  pillActive: {
    width: 58,
    height: 30,
    radius: 9999,
    background: "brand-muted",
  },
  unreadBadge: {
    width: 18,
    height: 18,
    radius: 9999,
    background: "success-strong",
    color: "primary-foreground",
    font: "label-badge-small",
  },
  label: {
    font: "label-xsmall",
    lineHeight: 16,
  },
} satisfies ComponentFigma;

