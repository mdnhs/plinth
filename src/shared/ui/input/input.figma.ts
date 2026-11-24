// Figma Input `87:717`, read with hosted get_design_context + get_metadata (2026-11-25). Variants:
// State=Default 87:661, Focus 87:674, Error 87:687, Error focus 170:159, Disabled 87:704 (all 320x90;
// the Focus renders are 326 wide because of the 3px ring). Rows: Label (13 Medium, 18 line), Box
// (1px border, padding 10/12, radius md, Body/Small 14/22 = 44 high), Helper (Caption 12, 16 line);
// gap 6. The Error helper is preceded by a 14px alert-circle. Focus ring = Focus/ring (3px accent),
// Error focus ring = Focus/ring-error (3px, #DC262633). The ring spread is checked on the computed
// box-shadow in the spec (ComponentFigma has no ring field).
import type { ComponentFigma } from "@/shared/lib/figma-types";

const frame = { width: 320, height: 90, gap: 6 } as const;
const label = {
  height: 18,
  font: "label-small",
  lineHeight: 18,
  color: "foreground",
} as const;
const box = {
  width: 320,
  height: 44,
  padding: [10, 12, 10, 12] as [number, number, number, number],
  radius: 8,
  font: "body-small",
  lineHeight: 22,
} as const;
const helper = { height: 16, font: "caption", lineHeight: 16 } as const;

export const inputFigma = {
  "default-frame": frame,
  "default-label": label,
  "default-box": {
    ...box,
    background: "background",
    color: "foreground",
    border: { width: 1, color: "input" },
  },
  "default-helper": { ...helper, color: "muted-foreground" },
  "focus-box": {
    ...box,
    background: "background",
    color: "foreground",
    border: { width: 1, color: "ring" },
  },
  "error-box": {
    ...box,
    background: "background",
    color: "foreground",
    border: { width: 1, color: "destructive" },
  },
  "error-helper": { ...helper, color: "destructive" },
  "error-icon": { width: 14, height: 14, color: "destructive" },
  "error-focus-box": {
    ...box,
    background: "background",
    color: "foreground",
    border: { width: 1, color: "destructive" },
  },
  "disabled-box": {
    ...box,
    background: "muted",
    color: "muted-foreground",
    border: { width: 1, color: "input" },
  },
  "disabled-label": label,
  "disabled-helper": { ...helper, color: "muted-foreground" },
} satisfies ComponentFigma;
