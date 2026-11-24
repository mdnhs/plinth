// Figma Dialog `87:873` (440x184), read with hosted get_design_context, get_metadata and get_variable_defs
// (2026-11-25): `background`, 1px `border`, radius 2xl (16), Shadow/lg, padding 24 (space-6), gap 20
// (space-5). Header 390x74 at (25, 25), gap 16: Icon wrap 40x40 `destructive-muted`, radius full, padding 10
// (space-2-5), 20px delete-02 in `destructive`; Stack 334x74 at (56, 0) in the header, gap 6: Title Heading/H3
// `foreground` 334x24, Body Body/Small `foreground-secondary` 334x44 at y = 30. Actions 390x40 at (25, 119),
// right-aligned, gap 8: Cancel (Outline Button) 77x40 at x = 174, Confirm (Destructive Button
// "Delete message") 131x38 at x = 259. The render (512x256) includes the Shadow/lg bleed, no scrim.
// Scrim: Overlay / Menu sheet 2025:1982 draws rgba(0, 0, 0, 0.45) (no variable bound); the token `overlay`
// (#18181b, tokens-extra.md: "Scrim, 40-45% layer opacity") at 45% layer opacity is used.
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const dialogFigma = {
  content: {
    width: 440,
    height: 184,
    padding: [24, 24, 24, 24],
    gap: 20,
    radius: 16,
    border: { width: 1, color: "border" },
    background: "background",
    shadow: "lg",
  },
  header: { width: 390, height: 74, gap: 16, radius: 0 },
  icon: {
    width: 40,
    height: 40,
    padding: [10, 10, 10, 10],
    radius: 9999,
    background: "destructive-muted",
    color: "destructive",
  },
  text: { width: 334, height: 74, gap: 6, radius: 0 },
  title: {
    width: 334,
    height: 24,
    font: "heading-h3",
    lineHeight: 24,
    color: "foreground",
    radius: 0,
  },
  description: {
    width: 334,
    height: 44,
    font: "body-small",
    color: "foreground-secondary",
    radius: 0,
  },
  footer: { width: 390, height: 40, gap: 8, radius: 0 },
  cancel: {
    width: 77,
    height: 40,
    padding: [10, 16, 10, 16],
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
    color: "foreground",
    font: "label-small",
  },
  confirm: {
    width: 131,
    height: 38,
    padding: [10, 16, 10, 16],
    radius: 8,
    background: "destructive",
    color: "primary-foreground",
    font: "label-small",
  },
  overlay: { radius: 0, background: "overlay", opacity: 0.45 },
} satisfies ComponentFigma;

/** Child positions relative to the dialog (Figma metadata of 87:873). */
export const dialogLayout = {
  header: [25, 25],
  icon: [25, 25],
  text: [81, 25],
  description: [81, 55],
  footer: [25, 119],
  cancel: [199, 119],
  confirm: [284, 119],
} as const;
