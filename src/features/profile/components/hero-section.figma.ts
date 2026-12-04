// Figma Row / Hero: 1440 `2019:923` (Profile section `2019:1841`) and 390 `65:688` (Profile section `65:1606`).
// Sizes, paddings, gaps, fonts and colours read from the nodes with the hosted Figma MCP (2026-12-05).
// `at` is the element's offset from the profile section's top-left corner (border box), in px.
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const heroFigma1440 = {
  inner: { width: 896, radius: 0, border: { width: [0, 1, 0, 1], color: "border" } },
  cover: { width: 894, height: 224, radius: 0 },
  profile: { width: 894, padding: [80, 32, 40, 32], gap: 20, radius: 0 },
  avatar: {
    width: 128,
    height: 128,
    radius: 9999,
    border: { width: 5, color: "background" },
  },
  nameRow: { width: 830, height: 120, gap: 24, radius: 0 },
  identity: { gap: 10, radius: 0 },
  statusPill: {
    height: 28,
    padding: [5, 12, 5, 10],
    gap: 8,
    radius: 9999,
    border: { width: 1, color: "brand-border" },
    background: "brand-subtle",
    color: "brand-foreground",
    font: "label-xsmall",
    lineHeight: 16,
  },
  statusDot: { width: 8, height: 8, radius: 9999, background: "success" },
  name: { height: 48, font: "heading-h1", color: "foreground", radius: 0 },
  roleLocation: { height: 24, gap: 8, radius: 0 },
  role: { height: 20, font: "label-default", lineHeight: 20, color: "muted-foreground", radius: 0 },
  roleDot: { height: 24, font: "body-default", color: "muted-foreground", radius: 0 },
  location: {
    height: 24,
    gap: 6,
    font: "body-default",
    color: "muted-foreground",
    radius: 0,
  },
  locationIcon: { width: 20, height: 20, radius: 0 },
  socials: { width: 206, height: 44, gap: 10, radius: 0 },
  social: {
    width: 44,
    height: 44,
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
    color: "foreground",
  },
  socialIcon: { width: 22, height: 22, radius: 0 },
  tagline: { width: 830, height: 48, font: "heading-h3", color: "foreground", radius: 0 },
  bio: { width: 830, height: 56, font: "body-large", color: "foreground-secondary", radius: 0 },
  ctas: { height: 40, gap: 12, radius: 0 },
} satisfies ComponentFigma;

/**
 * Offsets in the 1440 profile section (Figma x / y of `2019:1842`..`2019:1864`). The location group's x follows the
 * role text's rendered width, so it is not pinned (its 6px gap and 20px icon are).
 */
export const heroOffsets1440 = {
  avatar: { x: 32, y: -64 },
  nameRow: { x: 32, y: 80 },
  socials: { x: 32 + 624, y: 80 + 38 },
  roleLocation: { x: 32, y: 80 + 96 },
  tagline: { x: 32, y: 220 },
  bio: { x: 32, y: 288 },
  ctas: { x: 32, y: 364 },
} as const;

export const heroFigma390 = {
  cover: { width: 390, height: 150, radius: 0 },
  profile: { width: 390, padding: [64, 20, 40, 20], gap: 20, radius: 0 },
  avatar: { width: 96, height: 96, radius: 9999, border: { width: 5, color: "background" } },
  nameRow: { width: 350, height: 196, gap: 20, radius: 0 },
  identity: { width: 350, height: 132, gap: 10, radius: 0 },
  name: { height: 36, font: "heading-h2", color: "foreground", radius: 0 },
  roleLocation: { width: 350, height: 48, gap: 4, radius: 0 },
  role: { height: 20, font: "label-default", lineHeight: 20, color: "muted-foreground", radius: 0 },
  location: { height: 24, gap: 6, font: "body-default", color: "muted-foreground", radius: 0 },
  locationIcon: { width: 20, height: 20, radius: 0 },
  socials: { width: 206, height: 44, gap: 10, radius: 0 },
  tagline: { width: 350, height: 57, font: "heading-h4", color: "foreground", radius: 0 },
  bio: { width: 350, height: 96, font: "body-default", color: "foreground-secondary", radius: 0 },
  ctas: { height: 40, gap: 12, radius: 0 },
} satisfies ComponentFigma;

/** Offsets in the 390 profile section (Figma x / y of `65:1607`..`65:1627`). */
export const heroOffsets390 = {
  avatar: { x: 20, y: -48 },
  nameRow: { x: 20, y: 64 },
  roleLocation: { x: 20, y: 64 + 84 },
  location: { x: 20, y: 64 + 84 + 24 },
  socials: { x: 20, y: 64 + 152 },
  tagline: { x: 20, y: 280 },
  bio: { x: 20, y: 357 },
  ctas: { x: 20, y: 473 },
} as const;
