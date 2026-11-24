// Figma Sticky Navbar / Mobile `150:536`, read with hosted get_design_context, get_metadata and get_screenshot
// (2026-11-25): State=Closed 150:534 (390x56, render 394x60, the bar at (2, 1)) and State=Open 158:432
// (390x844; the menu sheet 158:445 at (78, 0), 312x844). Overlay / Menu sheet 2025:1981 is the same sheet
// (group label "MENU" there, "ON THIS PAGE" in the Open state).
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const mobileNavbarFigma = {
  /** The closed bar 150:534: padding 8/12/8/16, gap 8 (the fill, hairline and line are BarSurface). */
  bar: {
    width: 390,
    height: 56,
    padding: [8, 12, 8, 16],
    gap: 8,
    radius: 0,
    background: "transparent",
  },
  avatar: { width: 28, height: 28, radius: 9999 },
  name: { width: 51, height: 19, font: "heading-h4", color: "foreground", lineHeight: 19 },
  /** "Contact" 150:496: 40px `primary` circle, 18px mail-01 at (11, 11). */
  contact: {
    width: 40,
    height: 40,
    radius: 9999,
    background: "primary",
    color: "primary-foreground",
    border: { width: 0, color: "border" },
  },
  /** "Menu (opens sheet)" 158:427: 40px `background` circle, 1px `border`, 20px menu-01 at (10, 10). */
  menuButton: {
    width: 40,
    height: 40,
    radius: 9999,
    background: "background",
    color: "foreground",
    border: { width: 1, color: "border" },
  },
  /** "Scroll progress" 150:500: 125x2 (progress 125/390), right corners 1. */
  progress: { width: 125, height: 2, radius: [0, 1, 1, 0] },

  /** Header 158:446: 311x113, padding 56/16/16/20, gap 12, 1px `border` bottom. */
  header: {
    width: 311,
    height: 113,
    padding: [56, 16, 16, 20],
    gap: 12,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  headerAvatar: { width: 40, height: 40, radius: 9999 },
  /** Title 158:448: 223x37 at (72, 57.5), gap 2. */
  title: { width: 223, height: 37, gap: 2 },
  /** Name 158:449 86x19 Heading/H4; role 158:450 149x16 Caption (widths are whole pixels in Figma). */
  fullName: { height: 19, font: "heading-h4", color: "foreground", lineHeight: 19 },
  role: { height: 16, font: "caption", color: "muted-foreground", lineHeight: 16 },
  /** "Close (Esc)" 158:451: 36x36 at (260, 12), radius 8, 18px cancel-01 at (9, 9). */
  close: { width: 36, height: 36, radius: 8, background: "transparent", color: "foreground" },
  /** "Group label" 158:455: 311x40, padding 20/0/6/20; text 94x14 Mono/Eyebrow. */
  groupLabel: { width: 311, height: 40, padding: [20, 0, 6, 20] },
  groupText: { height: 14, font: "mono-eyebrow", color: "muted-foreground", lineHeight: 14 },
  /** "Nav" 158:457: 311x320 at y 153, padding 0/12, gap 2. */
  nav: { width: 311, height: 320, padding: [0, 12, 0, 12], gap: 2 },
  /** Item 158:458: 288x44, padding 0/12/0/16, radius 8, Label/Default (20px line). */
  row: {
    width: 288,
    height: 44,
    padding: [0, 12, 0, 16],
    radius: 8,
    background: "transparent",
    color: "foreground",
    font: "label-default",
    lineHeight: 20,
  },
  /** Item / Projects 158:460 (active): `muted` fill, Label/Default Strong (15 SemiBold) `brand-foreground`. */
  rowActive: {
    width: 288,
    height: 44,
    padding: [0, 12, 0, 16],
    radius: 8,
    background: "muted",
    color: "brand-foreground",
    lineHeight: 20,
  },
  /** "Active line" 158:462: 4x22 at (0, 11), right corners 4, `brand`. */
  activeLine: { width: 4, height: 22, radius: [0, 4, 4, 0], background: "brand" },
  /** Footer 158:474: 311x139 at y 705, padding 16/20/32, gap 14, 1px `border` top. */
  footer: {
    width: 311,
    height: 139,
    padding: [16, 20, 32, 20],
    gap: 14,
    radius: 0,
    border: { width: [1, 0, 0, 0], color: "border" },
  },
} satisfies ComponentFigma;

/** Positions in the Open state (x, y relative to the sheet, or to the bar for the bar's children). */
export const mobileNavbarLayout = {
  avatar: [16, 14],
  name: [52, 18.5],
  contact: [290, 8],
  menuButton: [338, 8],
  sheet: [78, 0, 312, 844],
  header: [1, 0],
  headerAvatar: [21, 56],
  title: [73, 57.5],
  close: [261, 12],
  groupLabel: [1, 113],
  groupText: [21, 133],
  nav: [1, 153],
  /** Rows at x 13 (12 in the nav), y 153 + 46 n. */
  rowX: 13,
  rowY: [153, 199, 245, 291, 337, 383, 429],
  footer: [1, 705],
} as const;

/** The Open state's rows: the sections plus "Let’s Talk" (contact.menuLabel). Figma's mobile label is "Tech stack". */
export const mobileNavbarSections = [
  { id: "experience", label: "Experience" },
  { id: "projects", label: "Projects" },
  { id: "github", label: "GitHub" },
  { id: "stack", label: "Tech stack" },
  { id: "education", label: "Education" },
  { id: "blog", label: "Blog" },
];

export const mobileNavbarDemoSections = mobileNavbarSections.map((s) => ({
  id: `m-${s.id}`,
  label: s.label,
}));
