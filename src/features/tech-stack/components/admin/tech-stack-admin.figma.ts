// Figma Admin v2 — Tech stack `97:2615` (Content `97:2759`), read with the hosted Figma MCP (2026-12-07). Undrawn parts
// are compared against the nearest drawn look only (strict layer): the hidden tile (OD-179), the sheet in the
// Education `97:3186` frame (OD-179), the group dialogs on the shared Dialog `87:873` (OD-180), the empty state
// (`101:4484` look, OD-182) and Add technology disabled (OD-182).
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const techStackAdminFigma = {
  // Content 97:2759: 1104 inside the 40px side padding; header, banner and columns 24 apart (y 32, 114, 204).
  content: { width: 1104, gap: 24, radius: 0 },
  // Columns 97:2803: Groups 720 + Settings column 360, 24 apart.
  columns: { width: 1104, gap: 24, radius: 0 },
  // Page header 97:2780: 1104x58, items-end, gap 16; title block gap 4 (Heading/Admin Page over Body/Small).
  header: { width: 1104, height: 58, gap: 16, radius: 0 },
  title: { font: "heading-admin-page", color: "foreground", radius: 0 },
  description: { font: "body-small", color: "foreground-secondary", radius: 0 },
  // Actions 97:2784: 281x40, gap 8.
  actions: { width: 281, height: 40, gap: 8, radius: 0 },
  // Button / Add group 97:2760: outline, 121x40, padding 10/16, gap 8, radius md, 1px `input`, `background`.
  addGroup: {
    width: 121,
    height: 40,
    padding: [10, 16, 10, 16],
    gap: 8,
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
    color: "foreground",
    font: "label-small",
  },
  // Button / Add technology 97:2769: primary, 152x38, padding 10/16, gap 8, radius md.
  addTechnology: {
    width: 152,
    height: 38,
    padding: [10, 16, 10, 16],
    gap: 8,
    radius: 8,
    background: "primary",
    color: "primary-foreground",
    font: "label-small",
  },
  // Banner / Missing logos 97:2785: 1104x66, padding 12/12/12/16 inside the 1px border, gap 12, radius lg.
  banner: {
    width: 1104,
    height: 66,
    padding: [12, 12, 12, 16],
    gap: 12,
    radius: 10,
    border: { width: 1, color: "destructive-border" },
    background: "destructive-subtle",
  },
  bannerTitle: { font: "label-strong", lineHeight: 19, color: "foreground", radius: 0 },
  bannerDescription: { font: "caption", lineHeight: 16, color: "muted-foreground", radius: 0 },
  // Button / Upload logos 97:2793: outline, 138x40.
  bannerUpload: {
    width: 138,
    height: 40,
    padding: [10, 16, 10, 16],
    gap: 8,
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
  },
  // Groups 97:2804: 720 wide, gap 20.
  groups: { width: 720, gap: 20, radius: 0 },
  // Group / Frontend 97:2805: 720x221 (Tools and AI 195), radius xl, 1px `border`, `card`, Shadow/sm.
  card: {
    width: 720,
    radius: 14,
    border: { width: 1, color: "border" },
    background: "card",
    shadow: "sm",
  },
  // Group header 97:2806: 718x65, padding 16/12/16/16, gap 10, bottom `border`.
  cardHeader: {
    width: 718,
    height: 65,
    padding: [16, 12, 16, 16],
    gap: 10,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  handle: { width: 18, height: 18, radius: 4, color: "muted-foreground" },
  // 97:2814 Heading/H4 `foreground`; 97:2815 Caption `muted-foreground`.
  groupName: { font: "heading-h4", lineHeight: 19, color: "foreground", radius: 0 },
  groupCount: { font: "caption", lineHeight: 16, color: "muted-foreground", radius: 0 },
  // More 105:4598: 32x32, padding 6, radius md (the 44px hit area is an invisible pseudo-element).
  more: { width: 32, height: 32, padding: [6, 6, 6, 6], radius: 8, color: "foreground" },
  // Grid 97:2822: 718 wide, padding 16, gap 12.
  grid: { width: 718, padding: [16, 16, 16, 16], gap: 12, radius: 0 },
  // Tech / GitHub 97:2908: 104x96, padding 14/12/12/12 inside the 1px border, gap 10, radius lg, `background`.
  tile: {
    width: 104,
    height: 96,
    padding: [14, 12, 12, 12],
    gap: 10,
    radius: 10,
    border: { width: 1, color: "border" },
    background: "background",
  },
  // Tech / Next.js 97:2823: 104x122, dashed `destructive-border`.
  missingTile: {
    width: 104,
    height: 122,
    padding: [14, 12, 12, 12],
    gap: 10,
    radius: 10,
    border: { width: 1, color: "destructive-border" },
    background: "background",
  },
  // Logo 97:2909: 40x40, radius md, no fill (the 28px glyph contained).
  logoFrame: { width: 40, height: 40, radius: 8, background: "transparent" },
  logoImage: { width: 28, height: 28, radius: 0 },
  // Logo 97:2824: 40x40, radius md, `destructive-subtle`, 18px upload-04 in `destructive`.
  missingFrame: {
    width: 40,
    height: 40,
    radius: 8,
    background: "destructive-subtle",
    color: "destructive",
  },
  // 97:2828 Label/Small `foreground`; 97:2829 Caption `destructive`.
  tileName: { height: 18, font: "label-small", lineHeight: 18, color: "foreground", radius: 0 },
  tileHint: { height: 16, font: "caption", lineHeight: 16, color: "destructive", radius: 0 },
  // Add tile 97:2918: 104x96 (122 in a row with a hint), dashed `border-strong`, gap 8, Label/Small
  // `muted-foreground`.
  addTile: {
    width: 104,
    height: 96,
    padding: [14, 12, 12, 12],
    gap: 8,
    radius: 10,
    border: { width: 1, color: "border-strong" },
    color: "muted-foreground",
  },
  // Undrawn (OD-179): a hidden tile dims its content (logo and name) to 50% and adds "Hidden" (Caption
  // `muted-foreground`) with the hint's gap.
  hiddenContent: { opacity: 0.5, gap: 10, radius: 0 },
  hiddenCaption: {
    height: 16,
    font: "caption",
    lineHeight: 16,
    color: "muted-foreground",
    radius: 0,
  },
  // Card / Display 97:2961: 360x317, padding 20 inside the 1px border, gap 16, radius xl, Shadow/sm.
  display: {
    width: 360,
    height: 317,
    padding: [20, 20, 20, 20],
    gap: 16,
    radius: 14,
    border: { width: 1, color: "border" },
    background: "card",
    shadow: "sm",
  },
  displayTitle: { font: "heading-h4", lineHeight: 19, color: "foreground", radius: 0 },
  // Toggle / Auto-scroll 97:2963: 318x52 (Show names and Grayscale 318x36), gap 12, items at the top.
  toggleAutoScroll: { width: 318, height: 52, gap: 12, radius: 0 },
  toggle: { width: 318, height: 36, gap: 12, radius: 0 },
  // Field / Scroll speed 97:2981: 318x68 (label 18, gap 6, the 44px box radius md, 1px `input`).
  speedField: { width: 318, height: 68, gap: 6, radius: 0 },
  speedBox: {
    width: 318,
    height: 44,
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
    font: "body-small",
  },
  // Undrawn (OD-182), the `101:4489` look: the 520-wide Empty State, padding 48/24, gap 12.
  emptyState: { width: 520, padding: [48, 24, 48, 24], gap: 12, radius: 0 },
  // Undrawn (OD-182): Add technology disabled keeps the drawn box at 50% opacity.
  addTechnologyDisabled: { width: 152, height: 38, radius: 8, background: "primary", opacity: 0.5 },
} satisfies ComponentFigma;

/**
 * The technology sheet (OD-179, undrawn): the Education `Sheet / Edit education` `97:3186` frame through
 * `SideSheetEditor`, so the frame values are those of `educationSheetFigma`; the fields reuse the drawn Input
 * `87:717` box and the logo row the Experience `100:5222` look.
 */
export const techStackSheetFigma = {
  sheet: { width: 480, height: 900, radius: 0, background: "background", shadow: "sheet" },
  header: {
    width: 480,
    height: 79,
    padding: [18, 16, 18, 24],
    gap: 12,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  title: { height: 24, font: "heading-h3", lineHeight: 24, color: "foreground", radius: 0 },
  description: { font: "caption", lineHeight: 16, color: "muted-foreground", radius: 0 },
  close: { width: 36, height: 36, padding: [8, 8, 8, 8], radius: 8, color: "foreground" },
  body: { width: 480, padding: [20, 24, 20, 24], gap: 18, radius: 0 },
  field: { width: 432, height: 68, gap: 6, radius: 0 },
  fieldWithHelper: { width: 432, height: 90, gap: 6, radius: 0 },
  fieldLabel: { font: "label-small", lineHeight: 18, color: "foreground", radius: 0 },
  box: {
    width: 432,
    height: 44,
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
    font: "body-small",
    color: "foreground",
  },
  // Logo row 100:5222: dashed `border`, radius lg, padding 14/16, gap 16.
  logoRow: {
    width: 432,
    padding: [14, 16, 14, 16],
    gap: 16,
    radius: 10,
    border: { width: 1, color: "border" },
  },
  show: { width: 432, height: 36, gap: 12, radius: 0 },
  footer: {
    width: 480,
    height: 69,
    padding: [14, 24, 14, 24],
    gap: 8,
    radius: 0,
    border: { width: [1, 0, 0, 0], color: "border" },
  },
  delete: { width: 97, height: 38, radius: 8, background: "transparent", color: "destructive" },
  cancel: { width: 77, height: 40, radius: 8, border: { width: 1, color: "input" } },
  save: { width: 117, height: 38, radius: 8, background: "primary", color: "primary-foreground" },
} satisfies ComponentFigma;

/** The group dialogs (OD-180, undrawn): the shared Dialog `87:873` (440 wide, padding 24, gap 20, radius 2xl). */
export const techStackDialogFigma = {
  dialog: {
    width: 440,
    padding: [24, 24, 24, 24],
    gap: 20,
    radius: 16,
    border: { width: 1, color: "border" },
    background: "background",
    shadow: "lg",
  },
  title: { font: "heading-h3", lineHeight: 24, color: "foreground", radius: 0 },
} satisfies ComponentFigma;
