// Figma Experience Card `20:32`, read with hosted get_design_context + get_metadata (2026-11-25).
// Open 20:2 760x224, Closed 20:22 760x144: bg card, 1px border, radius lg (10), padding 18/20, gap 10.
// Header 20:3: Heading (role Heading/H3 foreground; company Label/Default muted-foreground; period
// Body/Small muted-foreground with "Present" brand-foreground) + Toggle button 32x32 radius md, border,
// Open fill accent / Closed fill background, 18px arrow-up-01 / arrow-down-01. Description Body/Small
// muted-foreground; Open adds Separator 1px border, Details (Body/Small foreground, pt 4, gap 14) and the
// Text Link "View Details" (102x19).
import type { ComponentFigma } from "@/shared/lib/figma-types";

const root: ComponentFigma[string] = {
  width: 760,
  padding: [18, 20, 18, 20],
  gap: 10,
  radius: 10,
  border: { width: 1, color: "border" },
  background: "card",
};

export const experienceCardFigma = {
  open: { ...root, height: 224 },
  closed: { ...root, height: 144 },
  roleText: { color: "foreground", font: "heading-h3" },
  // Figma rounds the 15px auto line to 20px (Chrome: 21).
  companyText: { color: "muted-foreground", font: "label-default", lineHeight: 20 },
  periodText: { color: "muted-foreground", font: "body-small" },
  presentText: { color: "brand-foreground", font: "body-small" },
  summaryText: { color: "muted-foreground", font: "body-small" },
  detailsText: { color: "foreground", font: "body-small" },
  toggleOpen: {
    width: 32,
    height: 32,
    radius: 8,
    border: { width: 1, color: "border" },
    background: "accent",
  },
  toggleClosed: {
    width: 32,
    height: 32,
    radius: 8,
    border: { width: 1, color: "border" },
    background: "background",
  },
  separator: { height: 1, background: "border" },
} satisfies ComponentFigma;
