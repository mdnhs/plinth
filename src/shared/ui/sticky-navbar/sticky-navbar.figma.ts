// Figma Sticky Navbar / Desktop `150:488`, read with hosted get_design_context, get_metadata and
// get_variable_defs (2026-11-25). Variants Active=Experience 150:354, Projects 150:379, GitHub 150:406,
// Stack 150:433, Education 150:460, Blog 150:487, each 896x56 (render 900x60 or 930x60, the bar at (2, 1)).
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const stickyNavbarFigma = {
  /** The bar: no fill of its own (the fill is a layer, `background` at 85%, see `fillAlpha`), square. */
  bar: { width: 896, height: 56, radius: 0, background: "transparent" },
  /** Fill layer: `background` 85% (asserted separately), Shadow/xs as a drop-shadow filter. */
  fill: { width: 896, height: 56, radius: 0 },
  /** "Border" 150:356: 1px at y 55, `border`. */
  hairline: { width: 896, height: 1, radius: 0, background: "border" },
  /** "Inner (max-w-4xl 896)" 150:357: padding 0/24, gap 16. */
  inner: { width: 896, height: 56, padding: [0, 24, 0, 24], gap: 16, radius: 0 },
  /** "Brand" 150:358 at (24, 14): 87x28, gap 8. */
  brand: { width: 87, height: 28, gap: 8 },
  /** Avatar ellipse 28x28. */
  avatar: { width: 28, height: 28, radius: 9999 },
  /** Name 150:360: Heading/H4 `foreground`, 51x19 at (36, 4.5) in the brand. */
  name: { width: 51, height: 19, font: "heading-h4", color: "foreground", lineHeight: 19 },
  /** "Section links" 150:361 at (127, 0): 646x56, gap 2, centred. */
  links: { width: 646, height: 56, gap: 2 },
  /** Nav Link in the bar: 56 high, padding 0/12, radius md. */
  link: {
    height: 56,
    padding: [0, 12, 0, 12],
    radius: 8,
    background: "transparent",
    color: "muted-foreground",
    font: "label-small",
  },
  linkActive: {
    height: 56,
    padding: [0, 12, 0, 12],
    radius: 8,
    background: "transparent",
    color: "brand-foreground",
    font: "label-strong",
  },
  /** Indicator 155:9591: 4px `brand`, 12px in from each side, flush with the bottom, top corners 4. */
  indicator: { height: 4, background: "brand", radius: [4, 4, 0, 0] },
  /** Button 150:368 (Primary, no icon) at (789, 9): 83x38. */
  contact: {
    width: 83,
    height: 38,
    padding: [10, 16, 10, 16],
    radius: 8,
    background: "primary",
    color: "primary-foreground",
    font: "label-small",
  },
  /** "Scroll progress" 150:369: 2px at the top-left, right corners 1px. */
  progress: { height: 2, radius: [0, 1, 1, 0] },
} satisfies ComponentFigma;

/** Fill alpha of the bar (`background` at 85%, Figma: "85% white + 16px backdrop blur"). */
export const stickyNavbarFillAlpha = 0.85;
/** The backdrop blur in CSS px (Figma code: backdrop-blur 8px; the description's 16 is Figma's blur radius). */
export const stickyNavbarBlur = 8;

export const stickyNavbarSections = [
  { id: "experience", label: "Experience" },
  { id: "projects", label: "Projects" },
  { id: "github", label: "GitHub" },
  { id: "stack", label: "Stack" },
  { id: "education", label: "Education" },
  { id: "blog", label: "Blog" },
];

/** The live demo's sections (ids unique in the gallery page). */
export const stickyNavbarDemoSections = stickyNavbarSections.map((s) => ({
  id: `demo-${s.id}`,
  label: s.label,
}));

export type StickyNavbarVariant = {
  name: string;
  nodeId: string;
  activeId: string;
  /** Node widths of the six links (whole pixels). */
  links: readonly number[];
  /** x of each link in "Section links" (Figma centres them, so .5 appears). */
  linkX: readonly number[];
  /** Figma "Scroll progress" width in px (the two last overflow the 896 bar: a Figma defect). */
  progressPx: number;
  renderWidth: 900 | 930;
};

export const stickyNavbarVariants: readonly StickyNavbarVariant[] = [
  {
    name: "experience",
    nodeId: "150:354",
    activeId: "experience",
    links: [99, 76, 67, 59, 86, 51],
    linkX: [99, 200, 278, 347, 408, 496],
    progressPx: 230,
    renderWidth: 900,
  },
  {
    name: "projects",
    nodeId: "150:379",
    activeId: "projects",
    links: [93, 81, 67, 59, 86, 51],
    linkX: [99.5, 194.5, 277.5, 346.5, 407.5, 495.5],
    progressPx: 461,
    renderWidth: 900,
  },
  {
    name: "github",
    nodeId: "150:406",
    activeId: "github",
    links: [93, 76, 71, 59, 86, 51],
    linkX: [100, 195, 273, 346, 407, 495],
    progressPx: 691,
    renderWidth: 900,
  },
  {
    name: "stack",
    nodeId: "150:433",
    activeId: "stack",
    links: [93, 76, 67, 63, 86, 51],
    linkX: [100, 195, 273, 342, 407, 495],
    progressPx: 893,
    renderWidth: 900,
  },
  {
    name: "education",
    nodeId: "150:460",
    activeId: "education",
    links: [93, 76, 67, 59, 92, 51],
    linkX: [99, 194, 272, 341, 402, 496],
    progressPx: 1094,
    renderWidth: 930,
  },
  {
    name: "blog",
    nodeId: "150:487",
    activeId: "blog",
    links: [93, 76, 67, 59, 86, 54],
    linkX: [100.5, 195.5, 273.5, 342.5, 403.5, 491.5],
    progressPx: 1296,
    renderWidth: 930,
  },
];
