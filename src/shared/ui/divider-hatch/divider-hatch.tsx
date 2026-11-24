import { useId } from "react";

/*
 * Figma Divider / Hatch 55:286: full-width 24px band, muted tint, diagonal border-strong lines every 8px
 * (45 degrees, top-left to bottom-right, one line through each (8k, 0)), and a 1px border rule on the
 * top and bottom row (seen in the Figma render, not in its SVG asset: docs/figma-issues.md).
 * The lines are an SVG pattern (8x8 tile). stroke-width is 1.01, not 1: Chrome draws an exact 1px
 * diagonal as a hairline with no area anti-aliasing, while 1.01 renders pixel-identical to Figma.
 */
export function DividerHatch() {
  // Own id per instance: duplicate ids resolve to the first element, which breaks every later hatch if
  // that one sits in a display:none subtree (and a gallery section id once shadowed a fixed one).
  const id = useId();
  return (
    <div aria-hidden="true" className="relative h-6 w-full overflow-hidden bg-muted">
      <svg width="100%" height="24" className="absolute inset-0 block">
        <defs>
          <pattern id={id} width="8" height="8" patternUnits="userSpaceOnUse">
            <path
              d="M-1 -1L9 9M-1 7L1 9M7 -1L9 1"
              fill="none"
              strokeWidth="1.01"
              className="stroke-border-strong"
            />
          </pattern>
        </defs>
        <rect width="100%" height="24" fill={`url(#${id})`} />
      </svg>
      <span data-rule="top" className="absolute inset-x-0 top-0 h-px bg-border" />
      <span data-rule="bottom" className="absolute inset-x-0 bottom-0 h-px bg-border" />
    </div>
  );
}
