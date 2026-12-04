// Figma Admin / Save Bar `87:837`: Dirty `87:730`, Saving `87:765`, Saved `87:806` (each 760x62).
import type { ComponentFigma } from "@/shared/lib/figma-types";

const root: ComponentFigma[string] = {
  width: 760,
  height: 62,
  padding: [10, 16, 10, 16],
  gap: 12,
  radius: 14,
  border: { width: 1, color: "border" },
  background: "background",
  shadow: "md",
};

export const adminSaveBarFigma = {
  dirty: root,
  saving: root,
  saved: root,
  titleActive: {
    font: "label-strong",
    color: "foreground",
    lineHeight: 19,
  },
  titleSaving: {
    font: "label-strong",
    color: "muted-foreground",
    lineHeight: 19,
  },
  detail: {
    font: "body-small",
    color: "muted-foreground",
  },
} satisfies ComponentFigma;

