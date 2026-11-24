// Figma Bottom Sheet `116:809` (390x286), read with hosted get_design_context, get_metadata and
// get_variable_defs (2026-11-25): `background`, radius 3xl (28) on the top corners only, Shadow/top
// (0 -4 16 0 #0000000F), padding 8 top (space-2), 12 sides (space-3), 34 bottom (no token), a column without gap.
// Grabber 366x15 at (12, 8): padding-bottom 10 (space-2-5), Handle 36x5 `border-strong` radius 3 at (165, 0)
// in it. Title 366x45 at (12, 23): padding 0/8/8 (space-2), gap 2 (space-0-5); Heading/H4 `foreground`
// "Software Engineer" 144x19 at (8, 0), Caption `muted-foreground` "Kestrel Labs · Published" 132x16 at
// (8, 21). Menu Items 366x46 at (12, 68 / 114 / 160 / 206): padding 14/10, gap 10, radius sm (6); Edit
// (pencil-edit-02), View on site (view), Duplicate (copy-01), Delete (delete-02, Destructive). No separator
// before Delete (the Menu Item description asks for one). The render (422x318) includes the Shadow/top bleed:
// the sheet at (16, 20) on the canvas grey.
import type { ComponentFigma } from "@/shared/lib/figma-types";

const row: ComponentFigma[string] = {
  width: 366,
  height: 46,
  padding: [14, 10, 14, 10],
  gap: 10,
  radius: 6,
  border: { width: 0, color: "border" },
  background: "transparent",
  font: "label-small",
  lineHeight: 18,
};

export const bottomSheetFigma = {
  content: {
    width: 390,
    height: 286,
    padding: [8, 12, 34, 12],
    gap: 0,
    radius: [28, 28, 0, 0],
    border: { width: 0, color: "border" },
    background: "background",
    shadow: "top",
  },
  grabber: { width: 366, height: 15, padding: [0, 0, 10, 0], radius: 0 },
  handle: { width: 36, height: 5, radius: 3, background: "border-strong" },
  header: { width: 366, height: 45, padding: [0, 8, 8, 8], gap: 2, radius: 0 },
  title: { height: 19, font: "heading-h4", lineHeight: 19, color: "foreground", radius: 0 },
  subtitle: { height: 16, font: "caption", lineHeight: 16, color: "muted-foreground", radius: 0 },
  item: { ...row, color: "foreground" },
  destructive: { ...row, color: "destructive" },
} satisfies ComponentFigma;

/** Boxes relative to the sheet (Figma metadata of 116:809); text widths are Figma's whole pixels. */
export const bottomSheetLayout = {
  grabber: [12, 8, 366, 15],
  handle: [177, 8, 36, 5],
  header: [12, 23, 366, 45],
  title: [20, 23, 144, 19],
  subtitle: [20, 44, 132, 16],
  items: [
    [12, 68, 366, 46],
    [12, 114, 366, 46],
    [12, 160, 366, 46],
    [12, 206, 366, 46],
  ],
} as const;
