import { useId } from "react";

function Hatch() {
  const id = useId();
  return (
    <svg aria-hidden="true" className="absolute inset-0 block size-full">
      <defs>
        <pattern id={id} width="8" height="8" patternUnits="userSpaceOnUse">
          {/* The Divider / Hatch tile (55:286): one 45° line per 8px, stroke 1.01 renders like Figma's 1px. */}
          <path
            d="M-1 -1L9 9M-1 7L1 9M7 -1L9 1"
            fill="none"
            strokeWidth="1.01"
            className="stroke-border-strong"
          />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}

/**
 * The page background stripes of the public frames (`Background / side stripes`: 1440 `2019:909`, 1920 `54:3703`):
 * two 28px `muted` strips with a 1px `border` on their outer side and `border-strong` hatch lines, flanking the 896
 * column from `lg` (x 244 / 1168 at 1440); 768 and 390 hide them. One layer for the whole page, under every row
 * (rows are transparent outside the column, so their full-width rules and the hatch dividers cross the strips, as
 * drawn). The hatch is the 45° / 8px tile of `Divider / Hatch`: each Figma frame stretches its own copy of the
 * vector to the frame height (slope 1.19 on Home 1440, 0.97 on the list, 1.34 on the detail page), so the frames
 * disagree with each other (OD-133). Place it first inside a `relative` page wrapper.
 */
export function PageStripes() {
  return (
    <div
      aria-hidden="true"
      data-slot="page-stripes"
      className="pointer-events-none absolute inset-0 hidden overflow-hidden lg:block"
    >
      {(["left", "right"] as const).map((side) => (
        <div
          key={side}
          data-slot={`page-stripe-${side}`}
          className={`absolute inset-y-0 w-7 border-border bg-muted ${
            side === "left" ? "left-[calc(50%-476px)] border-l" : "right-[calc(50%-476px)] border-r"
          }`}
        >
          <Hatch />
        </div>
      ))}
    </div>
  );
}
