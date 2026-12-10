// Figma Admin v2 — Sign in `101:4707` (1440x900), read with the hosted Figma MCP (2026-12-05).
// `at` offsets are from the card's top-left corner (border box); the card sits at (520, 196) in the frame.
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const signInFigma = {
  page: { width: 1440, height: 900, gap: 24, background: "app-background", radius: 0 },
  card: {
    width: 400,
    height: 468,
    padding: [32, 32, 32, 32],
    gap: 20,
    radius: 16,
    border: { width: 1, color: "border" },
    background: "background",
    shadow: "md",
  },
  heading: { width: 334, height: 58, gap: 4, radius: 0 },
  title: { height: 32, font: "heading-admin-page", color: "foreground", radius: 0 },
  description: { height: 22, font: "body-small", color: "muted-foreground", radius: 0 },
  field: { width: 334, height: 68, gap: 6, radius: 0 },
  remember: { height: 22, gap: 8, radius: 0 },
  rememberLabel: { height: 22, font: "body-small", color: "foreground", radius: 0 },
  forgot: { font: "caption", lineHeight: 18, color: "foreground", radius: 0 },
  submit: { width: 334, height: 38, radius: 8, background: "primary" },
  footnote: {
    width: 348,
    height: 16,
    font: "caption",
    lineHeight: 16,
    color: "muted-foreground",
    radius: 0,
  },
} satisfies ComponentFigma;

export const signInOffsets = {
  card: { x: 520, y: 196 },
  avatar: { x: 33, y: 33 },
  heading: { x: 33, y: 101 },
  email: { x: 33, y: 179 },
  password: { x: 33, y: 267 },
  remember: { x: 33, y: 355 },
  forgot: { font: "caption", lineHeight: 18, color: "foreground", radius: 0 },
  submit: { x: 33, y: 397 },
  footnote: { x: 546, y: 688 },
} as const;
