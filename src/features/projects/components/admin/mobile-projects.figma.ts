// Figma Mobile — Projects `109:5057` (Content `109:5071`: filter `116:5460`, failing draft card `109:5113`, published
// card `109:5128`) and the mobile Content row `108:4943`, read with the hosted Figma MCP (get_design_context,
// get_screenshot; 2026-12-06). Sizes at 390x844. The actions sheet and the editor are not drawn (OD-144): their values
// are the Experience looks (`108:5278`, `109:4940`, `109:4927`), compared strictly as for Experience.
import type { ComponentFigma } from "@/shared/lib/figma-types";

const mobileCard = {
  radius: 14,
  border: { width: 1, color: "border" },
  background: "card",
} as const;

export const mobileProjectListFigma = {
  // App bar trailing `I109:5058;107:4773`: a 40px round button with the 22px plus-sign.
  appBarAction: { width: 40, height: 40, radius: 9999 },
  // Content `109:5071`: padding 16/16/24, gap 16. Filter `116:5460`: Segmented Control 358x40, padding 4, gap 2.
  filter: {
    width: 358,
    height: 40,
    padding: [4, 4, 4, 4],
    gap: 2,
    radius: 10,
    background: "muted",
  },
  // Card / Skyvoya `109:5128`: 358x87, padding 10/8/10/10, gap 12, radius xl, 1px `border`, `card`, no shadow.
  card: { ...mobileCard, width: 358, height: 87, padding: [10, 8, 10, 10], gap: 12 },
  // Card / Mobile app (new) `109:5113`: the same box with the 1px `destructive-border`.
  warningCard: {
    ...mobileCard,
    width: 358,
    height: 87,
    padding: [10, 8, 10, 10],
    gap: 12,
    border: { width: 1, color: "destructive-border" },
  },
  // Thumbnail `109:5129`: 64x64, radius lg. Without a cover `109:5114`: `muted`, the 22px image-01 centred.
  thumb: { width: 64, height: 64, radius: 10 },
  emptyThumb: { width: 64, height: 64, radius: 10, background: "muted" },
  // Stack `109:5130`: 210x65, gap 4.
  stack: { width: 210, height: 65, gap: 4, radius: 0 },
  name: { height: 19, font: "label-strong", lineHeight: 19, color: "foreground", radius: 0 },
  host: { height: 16, font: "mono-small", lineHeight: 16, color: "muted-foreground", radius: 0 },
  // `109:5121`: Caption `destructive`, no icon.
  warning: { height: 16, font: "caption", lineHeight: 16, color: "destructive", radius: 0 },
  // More `109:5136`: 40x40, full radius, 22px more-horizontal.
  more: { width: 40, height: 40, radius: 9999 },
  // Hint (not drawn here; the Experience hint `108:5218`, OD-144): padding-left 4, gap 6, Caption `muted-foreground`.
  hint: {
    height: 16,
    padding: [0, 0, 0, 4],
    gap: 6,
    font: "caption",
    lineHeight: 16,
    color: "muted-foreground",
    radius: 0,
  },
} satisfies ComponentFigma;

/** The actions sheet in the Experience look (`108:5278`, OD-144): five items, as Skyvoya's sheet has. */
export const mobileProjectSheetFigma = {
  content: {
    width: 390,
    height: 367,
    padding: [8, 12, 34, 12],
    gap: 0,
    radius: [20, 20, 0, 0],
    border: { width: 0, color: "border" },
    background: "background",
    shadow: "top",
  },
  grabber: { width: 366, height: 17, padding: [2, 0, 10, 0], radius: 0 },
  handle: { width: 36, height: 5, radius: 4, background: "border" },
  header: { width: 366, height: 45, padding: [0, 8, 8, 8], gap: 2, radius: 0 },
  title: { height: 19, font: "heading-h4", lineHeight: 19, color: "foreground", radius: 0 },
  subtitle: { height: 16, font: "caption", lineHeight: 16, color: "muted-foreground", radius: 0 },
  item: {
    width: 366,
    height: 50,
    padding: [14, 12, 14, 12],
    gap: 14,
    radius: 14,
    font: "label-nav",
    color: "foreground",
    background: "transparent",
  },
  destructive: {
    width: 366,
    height: 50,
    padding: [14, 12, 14, 12],
    gap: 14,
    radius: 14,
    font: "label-nav",
    color: "destructive",
  },
  separator: { width: 366, height: 13, padding: [6, 8, 6, 8], radius: 0 },
} satisfies ComponentFigma;

/** The editor in the Experience look (`109:4940`, OD-144). */
export const mobileProjectEditFigma = {
  appBarAction: { width: 40, height: 40, radius: 9999 },
  status: { height: 22, padding: [0, 0, 0, 4], gap: 8, radius: 0 },
  statusText: { font: "caption", lineHeight: 16, color: "muted-foreground", radius: 0 },
  label: { width: 358, height: 16, padding: [0, 4, 0, 4], radius: 0 },
  labelText: { font: "label-group", lineHeight: 16, color: "foreground-secondary", radius: 0 },
  // Card / Basics `109:4964` look: 358 wide, padding 16, gap 16 (its height follows the project fields).
  basics: { ...mobileCard, width: 358, padding: [16, 16, 16, 16], gap: 16 },
  field: { width: 324, height: 68, gap: 6, radius: 0 },
  summary: { ...mobileCard, width: 358, padding: [16, 16, 16, 16], gap: 16 },
  actionBar: {
    width: 390,
    height: 109,
    padding: [12, 16, 30, 16],
    gap: 10,
    radius: 0,
    border: { width: [1, 0, 0, 0], color: "border" },
    background: "background",
    shadow: "top",
  },
} satisfies ComponentFigma;

export const projectContentRowFigma = {
  // Row / Projects `108:4943`: 356x62, padding 12/12/12/14, gap 12, bottom 1px `border`.
  row: {
    width: 356,
    height: 62,
    padding: [12, 12, 12, 14],
    gap: 12,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  // Icon wrap `108:4944`: 36x36, padding 8, radius lg, `muted`, 20px code-folder.
  icon: { width: 36, height: 36, padding: [8, 8, 8, 8], radius: 10, background: "muted" },
  // Count `108:4949`: 20 high, padding 2/8, full radius, `muted`, Label/XSmall `muted-foreground`.
  count: {
    height: 20,
    padding: [2, 8, 2, 8],
    radius: 9999,
    background: "muted",
    font: "label-xsmall",
    lineHeight: 16,
    color: "muted-foreground",
  },
} satisfies ComponentFigma;
