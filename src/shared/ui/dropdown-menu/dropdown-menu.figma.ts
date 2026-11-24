// Figma Dropdown Menu `116:762` (210x189), read with hosted get_design_context and get_metadata (2026-11-25):
// `background`, 1px `border`, radius lg (10), Shadow/md (0 1 3 0 #0000000A, 0 8 24 -4 #00000014), padding 4
// (space-1), a column without gap. Menu Items 200x34 at (5, 5), (5, 39), (5, 73), (5, 107): Edit
// (pencil-edit-02), View on site (view, drawn in the Hover state: `muted` fill), Duplicate (copy-01), Move
// to drafts (note-edit). Separator 200x9 at (5, 141): padding 4, a 192x1 `border` line. Delete (Destructive,
// pencil-edit-02 in `destructive`) at (5, 150). The render (250x229) includes the Shadow/md bleed (20 left
// and right, 12 top, 28 bottom).
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const dropdownMenuFigma = {
  content: {
    width: 210,
    height: 189,
    padding: [4, 4, 4, 4],
    gap: 0,
    radius: 10,
    border: { width: 1, color: "border" },
    background: "background",
    shadow: "md",
  },
  separator: {
    width: 200,
    height: 9,
    padding: [4, 4, 4, 4],
    radius: 0,
    background: "border",
    border: { width: 0, color: "border" },
  },
} satisfies ComponentFigma;

/** Row boxes relative to the menu (Figma metadata of 116:762). */
export const dropdownMenuLayout = [
  [5, 5, 200, 34],
  [5, 39, 200, 34],
  [5, 73, 200, 34],
  [5, 107, 200, 34],
  [5, 141, 200, 9],
  [5, 150, 200, 34],
] as const;
