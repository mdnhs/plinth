// Figma `Rich text style guide (backend content)` 58:401 (hosted get_design_context + get_metadata,
// 2026-12-05): each element 658 wide (article variant). Card variant: Experience Card details 27:42
// (Body/Small `foreground`) and the editor Document 100:5263 (Heading/H4, blocks 8 apart).
import type { ComponentFigma } from "@/shared/lib/figma-types";

const none = { radius: 0, border: { width: 0, color: "border" } } as const;

export const richTextContentFigma = {
  h2: { ...none, width: 658, height: 24, font: "heading-h3", lineHeight: 24, color: "foreground" },
  h3: { ...none, width: 658, height: 19, font: "heading-h4", lineHeight: 19, color: "foreground" },
  p: { ...none, width: 658, height: 48, font: "body-default", color: "muted-foreground" },
  strong: { color: "foreground" },
  a: { color: "foreground" },
  ul: {
    ...none,
    width: 658,
    height: 72,
    padding: [0, 0, 0, 22.5],
    font: "body-default",
    color: "foreground-secondary",
  },
  ol: {
    ...none,
    width: 658,
    height: 72,
    padding: [0, 0, 0, 22.5],
    font: "body-default",
    color: "foreground-secondary",
  },
  blockquote: {
    width: 658,
    height: 28,
    padding: [0, 0, 0, 16],
    radius: 0,
    border: { width: [0, 0, 0, 2], color: "foreground" },
    font: "body-large",
    color: "foreground",
  },
  code: {
    width: 77,
    height: 20,
    padding: [2, 6, 2, 6],
    radius: 6,
    border: { width: 0, color: "border" },
    background: "muted",
    font: "mono-small",
    lineHeight: 16,
    color: "foreground",
  },
  pre: {
    width: 658,
    height: 78,
    padding: [14, 16, 14, 16],
    radius: 10,
    border: { width: 1, color: "border" },
    background: "muted",
    font: "mono-small",
    lineHeight: 16,
    color: "foreground",
  },
  img: { width: 658, height: 240, radius: 10, border: { width: 0, color: "border" } },
  card: { ...none, gap: 8, font: "body-small", color: "foreground" },
  cardHeading: { ...none, height: 19, font: "heading-h4", lineHeight: 19, color: "foreground" },
  cardLine: { ...none, height: 22, font: "body-small", lineHeight: 22, color: "foreground" },
} satisfies ComponentFigma;
