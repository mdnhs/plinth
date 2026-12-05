// client: part of the Tiptap editor toolbar (roving focus, pressed state from the live editor)
"use client";

import type { ComponentProps, Ref } from "react";

/*
 * Figma Toolbar 100:5241 tools. Text tools (Paragraph ▾, I, U, • List, 1. List): padding 4/8, radius sm,
 * Label/Small 13 Medium on an 18px line (26 high); B is Label/Badge 12 Bold on 16 (24x24). Icon tools (Link,
 * Image, Code): padding 4/6, a 16px icon, no radius in the node (28x24). Pressed = `muted` fill (B and
 * • List in the node). Hover and focus are not drawn: hover `accent`, focus the project accent glow (a
 * shadow, so nothing moves) plus the forced-colors outline.
 */
const BASE =
  "inline-flex shrink-0 cursor-pointer items-center text-foreground outline-none select-none hover:bg-accent aria-pressed:bg-muted aria-expanded:bg-muted data-active:bg-muted aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-disabled:hover:bg-transparent focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--brand)_30%,transparent)] focus-visible:focus-forced";

const KIND = {
  text: "rounded-sm px-space-2 py-space-1 text-label-small leading-[18px] whitespace-nowrap",
  strong: "rounded-sm px-space-2 py-space-1 text-label-badge leading-4",
  icon: "px-space-1-5 py-space-1",
} as const;

export type ToolKind = keyof typeof KIND;

type ToolButtonProps = ComponentProps<"button"> & { kind: ToolKind; ref?: Ref<HTMLButtonElement> };

export function ToolButton({ kind, className, ...props }: ToolButtonProps) {
  return (
    <button
      type="button"
      data-slot="rich-text-tool"
      data-kind={kind}
      className={[BASE, KIND[kind], className].filter(Boolean).join(" ")}
      {...props}
    />
  );
}

export function ToolSeparator() {
  return (
    <span
      aria-hidden="true"
      data-slot="rich-text-tool-separator"
      className="h-[18px] w-px shrink-0 bg-border"
    />
  );
}
