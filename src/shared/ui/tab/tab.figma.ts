// Figma Tab `85:688` (State=Default `85:680` 51x42, State=Active `85:684` 51x43), hosted get_design_context
// and get_metadata (2026-11-25). Padding 10 / 2 / 12, gap 6, label "All" + Count pill "12".
// Default: Label/Nav (14 Medium, 20 line) `muted-foreground`, no border. Active: Label/Strong (14 SemiBold,
// 19 line box) `foreground` and a 2px `foreground` bottom border (hence 43 high). Count pill: `muted` fill,
// radius-full, padding 1 / 6, Label/XSmall (12 Medium); text `muted-foreground` (Default) or `foreground`.
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const tabFigma = {
  default: {
    width: 51,
    height: 42,
    padding: [10, 2, 12, 2],
    gap: 6,
    radius: 0,
    border: { width: 0, color: "foreground" },
    background: "transparent",
    color: "muted-foreground",
    font: "label-nav",
    lineHeight: 20,
  },
  active: {
    width: 51,
    height: 43,
    padding: [10, 2, 12, 2],
    gap: 6,
    radius: 0,
    border: { width: [0, 0, 2, 0], color: "foreground" },
    background: "transparent",
    color: "foreground",
    font: "label-strong",
    lineHeight: 19,
  },
  countDefault: {
    height: 18,
    padding: [1, 6, 1, 6],
    radius: 9999,
    border: { width: 0, color: "border" },
    background: "muted",
    color: "muted-foreground",
    font: "label-xsmall",
    lineHeight: 16,
  },
  countActive: {
    height: 18,
    padding: [1, 6, 1, 6],
    radius: 9999,
    border: { width: 0, color: "border" },
    background: "muted",
    color: "foreground",
    font: "label-xsmall",
    lineHeight: 16,
  },
} satisfies ComponentFigma;
