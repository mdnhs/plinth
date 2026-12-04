// Figma Admin / Nav Item `85:679`: Default `85:649` 224x36, Hover `85:659` 224x36, Active `85:669` 224x35.
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const adminNavItemFigma = {
  default: {
    width: 224,
    height: 36,
    padding: [8, 8, 8, 10],
    gap: 10,
    radius: 8,
    background: "transparent",
    color: "muted-foreground",
    font: "label-nav",
  },
  hover: {
    width: 224,
    height: 36,
    padding: [8, 8, 8, 10],
    gap: 10,
    radius: 8,
    background: "surface-subtle",
    color: "foreground",
    font: "label-nav",
  },
  active: {
    width: 224,
    height: 35,
    padding: [8, 8, 8, 10],
    gap: 10,
    radius: 8,
    background: "brand-subtle",
    color: "foreground",
    font: "label-strong",
    lineHeight: 19,
  },
  activeBar: {
    width: 3,
    height: 18,
    radius: 2,
  },
  unread: {
    padding: [1, 6, 1, 6],
    radius: 9999,
    background: "success-strong",
    color: "primary-foreground",
    font: "label-badge",
  },
} satisfies ComponentFigma;

