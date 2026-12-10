// Testimonials admin at 390 (TST-050, TST-051, TST-052, TST-076, OD-232). Drawn: the mobile Site row
// `Row / Testimonials` `109:5460` in the `109:5374` list of `Mobile — Site` `109:5316` (read with the hosted Figma MCP,
// get_design_context, 2026-12-08). Undrawn (OD-232), so their values are the nearest drawn looks: the cards (the
// Education mobile card, after the Experience card `108:5173`), the hint (`108:5218`), the bottom-sheet editor (the
// shared Bottom Sheet `116:809`, the mobile edit fields of `109:4940` and the Mobile Action Bar `109:4927`), the
// delete confirm as a bottom sheet (`116:809` holding the `87:873` content) and the Content row (`108:4952`).
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const testimonialsSiteRowFigma = {
  // Row / Testimonials `109:5460`: 356x52 (inside the list's 1px border), padding 10/14/10/10, gap 12, no fill (the
  // list `109:5374` is `card`, 1px `border`, radius xl), no stroke (the last row).
  row: {
    width: 356,
    height: 52,
    padding: [10, 14, 10, 10],
    gap: 12,
    radius: 0,
    background: "transparent",
    border: { width: 0, color: "border" },
  },
  list: { width: 358, radius: 14, border: { width: 1, color: "border" }, background: "card" },
  // Icon / drag-drop-vertical `109:5461` (stroke #63636B) and Icon / user `109:5468` (stroke #09090B): 20x20.
  handleIcon: { width: 20, height: 20, color: "muted-foreground" },
  icon: { width: 20, height: 20, color: "foreground" },
  // The label `109:5471`: Caption (Manrope Medium 12, normal line height), `foreground`.
  label: { font: "caption", color: "foreground", radius: 0 },
  // Switch `74:649` On: 36x20, `brand`.
  switch: { width: 36, height: 20, radius: 9999, background: "brand" },
} satisfies ComponentFigma;

/** Offsets in `109:5460` from the row's top-left corner: the icons' x and top, the label's x, the Switch's right end. */
export const testimonialsSiteRowAt = {
  handleIcon: 10,
  icon: 42,
  label: 74,
  switchEnd: 342,
  iconTop: 16,
} as const;

export const testimonialsContentRowFigma = {
  // Row / Education `108:4952` look (padding 12/12/12/14, gap 12) as the last row of the list, drawn as Row / Blog
  // `108:4970`: 356x61, no bottom stroke (the rows above are 62 with their 1px `border` below).
  row: {
    width: 356,
    height: 61,
    padding: [12, 12, 12, 14],
    gap: 12,
    radius: 0,
  },
  // Icon wrap `108:4953`: 36x36, padding 8, radius lg, `muted` (the 20px quote-down, OD-231).
  icon: { width: 36, height: 36, padding: [8, 8, 8, 8], radius: 10, background: "muted" },
  // Count `108:4958`: 20 high for one digit, padding 2/8, full radius, `muted`, Label/XSmall.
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

export const mobileTestimonialsListFigma = {
  // The app bar trailing "+" (the `107:4773` look of `108:5117`): a 40px round button.
  appBarAction: { width: 40, height: 40, radius: 9999 },
  // Card (OD-232, the Education mobile card look): 358x74 (14 + 44 + 14 inside the 1px border), padding 14, gap 12,
  // radius xl, 1px `border`, `card`, no shadow.
  card: {
    width: 358,
    height: 74,
    padding: [14, 14, 14, 14],
    gap: 12,
    radius: 14,
    border: { width: 1, color: "border" },
    background: "card",
  },
  // The 44px Avatar (the tile slot of `108:5173`, the Avatar `115:848` circle): the initials fill by index.
  avatar: { width: 44, height: 44, radius: 9999, background: "brand-muted", color: "foreground" },
  avatarWarning: { width: 44, height: 44, radius: 9999, background: "warning-subtle" },
  avatarMuted: { width: 44, height: 44, radius: 9999, background: "muted" },
  handle: { width: 44, height: 44, radius: 9999 },
  text: { height: 37, gap: 2, radius: 0 },
  name: { font: "label-strong", lineHeight: 19, color: "foreground", radius: 0 },
  line: { font: "caption", lineHeight: 16, color: "muted-foreground", radius: 0 },
  // Badge / Status Published (the `97:3170` badge): 22 high, full radius, `success-subtle`.
  badge: { height: 22, radius: 9999, background: "success-subtle" },
  // Hint (`108:5218` look): padding-left 4, gap 6, 16px drag-drop-vertical, Caption `muted-foreground`.
  hint: {
    height: 16,
    padding: [0, 0, 0, 4],
    gap: 6,
    font: "caption",
    lineHeight: 16,
    color: "muted-foreground",
    radius: 0,
  },
  // The empty state's card: radius xl, 1px `border`, `card` (the list card at 358).
  empty: { width: 358, radius: 14, border: { width: 1, color: "border" }, background: "card" },
} satisfies ComponentFigma;

export const mobileTestimonialsSheetFigma = {
  // The bottom sheet (OD-172, shared Bottom Sheet `116:809`): 390 wide, `background`, radius 3xl on the top corners,
  // Shadow/top, 12 below the top of the 844 screen.
  content: {
    width: 390,
    height: 832,
    radius: [28, 28, 0, 0],
    background: "background",
    shadow: "top",
  },
  // Grabber (`116:809`): 8 above and 10 below the 36x5 `border-strong` handle, radius 3.
  grabber: { width: 390, height: 23, padding: [8, 0, 10, 0], radius: 0 },
  handle: { width: 36, height: 5, radius: 3, background: "border-strong" },
  // Header: padding 0/12/12/20, gap 12, bottom 1px `border`; the Heading/H4 title over the Caption subtitle (gap 2).
  header: {
    width: 390,
    padding: [0, 12, 12, 20],
    gap: 12,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  title: { height: 19, font: "heading-h4", lineHeight: 19, color: "foreground", radius: 0 },
  subtitle: { height: 16, font: "caption", lineHeight: 16, color: "muted-foreground", radius: 0 },
  close: { width: 36, height: 36, padding: [8, 8, 8, 8], radius: 8 },
  // Body: padding 16 (the `109:4940` content), gap 18 (the `97:3195` field stack), single column.
  body: { width: 390, padding: [16, 16, 16, 16], gap: 18, radius: 0 },
  // Quote: the Textarea `87:718` at 358 (label row with the counter, the box, the helper), gap 6.
  quoteField: { width: 358, gap: 6, radius: 0 },
  // Name, Role, Company (the `109:4964` field look): 358x68; Initials with its helper 358x90.
  field: { width: 358, height: 68, gap: 6, radius: 0 },
  fieldWithHelper: { width: 358, height: 90, gap: 6, radius: 0 },
  // Photo row (the Experience logo row `100:5222` look at 358): padding 14/16, gap 16, radius lg.
  photoRow: {
    width: 358,
    padding: [14, 16, 14, 16],
    gap: 16,
    radius: 10,
    border: { width: 1, color: "border" },
  },
  // Toggle / Show (`97:3286` look) at 358: 36 high, gap 12.
  show: { width: 358, height: 36, gap: 12, radius: 0 },
  // Mobile Action Bar (`109:4927`): 390 wide, padding 12/16/30, gap 10, top 1px `border`, `background`, Shadow/top.
  actionBar: {
    width: 390,
    padding: [12, 16, 30, 16],
    gap: 10,
    radius: 0,
    border: { width: [1, 0, 0, 0], color: "border" },
    background: "background",
    shadow: "top",
  },
  // The one primary button (OD-172, the `107:4914` Publish spanning the row): 358x38, radius md, `primary`.
  save: {
    width: 358,
    height: 38,
    radius: 8,
    background: "primary",
    color: "primary-foreground",
    font: "label-small",
  },
  // The Delete link (the Discard link look of `109:4927`, in `destructive`): Caption.
  delete: { font: "caption", lineHeight: 16, color: "destructive", radius: 0 },
} satisfies ComponentFigma;

export const mobileTestimonialsDeleteFigma = {
  // The delete confirm below lg (OD-232; the shared Bottom Sheet `116:809` holding the `87:873` content): 390 wide at
  // the bottom, `background`, radius 3xl on the top corners, Shadow/top, padding 23/24/34, gap 20.
  content: {
    width: 390,
    padding: [23, 24, 34, 24],
    gap: 20,
    radius: [28, 28, 0, 0],
    background: "background",
    shadow: "top",
  },
  handle: { width: 36, height: 5, radius: 3, background: "border-strong" },
  // The footer buttons share the 342 row (gap 8), 44 high.
  button: { height: 44, radius: 8 },
} satisfies ComponentFigma;
