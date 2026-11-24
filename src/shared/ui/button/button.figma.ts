// Figma Button `59:441`, read with hosted get_design_context (2026-11-25). Label/Small 13 Medium,
// padding 10/16, gap 8, radius md (8). Variant nodes: Primary 59:366/371/376/381/386, Outline
// 59:391..411, Ghost 59:416..436, Destructive 85:697/701/705 (no Focus or Pressed node).
// Sizes include the 1px border: Outline 100x40 at rest, Ghost 100x40 only when focused (border ring).
// Primary Focus has no border (98x38). Hover/Pressed Primary are literals #27272a / #000 in Figma
// (tokens primary-hover / primary-pressed); Destructive Disabled fill is the literal #f87171.
import type { ComponentFigma, TextStyleName } from "@/shared/lib/figma-types";

const base = {
  padding: [10, 16, 10, 16] as [number, number, number, number],
  gap: 8,
  radius: 8,
  font: "label-small" as TextStyleName,
};
const solid = { ...base, width: 98, height: 38, color: "primary-foreground" } as const;
const outline = { ...base, width: 100, height: 40, color: "foreground" } as const;
const ghost = { ...base, width: 98, height: 38, color: "foreground" } as const;

export const buttonFigma = {
  "primary-default": { ...solid, background: "primary" },
  "primary-hover": { ...solid, background: "primary-hover" },
  "primary-focus": { ...solid, background: "primary" },
  "primary-pressed": { ...solid, background: "primary-pressed" },
  "primary-disabled": { ...solid, background: "primary", opacity: 0.5 },
  "outline-default": { ...outline, background: "background", border: { width: 1, color: "input" } },
  "outline-hover": { ...outline, background: "accent", border: { width: 1, color: "input" } },
  "outline-focus": { ...outline, background: "background", border: { width: 1, color: "ring" } },
  "outline-pressed": { ...outline, background: "border", border: { width: 1, color: "input" } },
  "outline-disabled": {
    ...outline,
    background: "background",
    border: { width: 1, color: "input" },
    opacity: 0.5,
  },
  "ghost-default": { ...ghost, background: "transparent" },
  "ghost-hover": { ...ghost, background: "accent" },
  "ghost-focus": {
    ...ghost,
    width: 100,
    height: 40,
    background: "transparent",
    border: { width: 1, color: "ring" },
  },
  "ghost-pressed": { ...ghost, background: "border" },
  "ghost-disabled": { ...ghost, background: "transparent", opacity: 0.5 },
  "destructive-default": { ...solid, background: "destructive" },
  "destructive-hover": { ...solid, background: "destructive-strong" },
  "destructive-disabled": { ...solid, background: "destructive-disabled", opacity: 0.5 },
} satisfies ComponentFigma;
