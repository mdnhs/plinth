// client: measures the row so the stack pills that do not fit fold into the "+N" pill (one row, as Figma draws it).
"use client";

import { useLayoutEffect, useRef, useState } from "react";

export const MAX_PILLS = 3;
const GAP = 6;

/**
 * How many of the first pills fit one row of `available` px next to the "+N" pill (PRJ-062): at most
 * `widths.length` (the first three), at least one. `moreWidth` is the "+N" pill's width; no "+N" pill is needed
 * when every item shows.
 */
export function fittingPills(
  widths: readonly number[],
  moreWidth: number,
  total: number,
  available: number,
): number {
  for (let k = widths.length; k > 1; k--) {
    const pills = widths.slice(0, k).reduce((a, b) => a + b, 0) + GAP * (k - 1);
    const more = k < total ? GAP + moreWidth : 0;
    if (pills + more <= available + 0.5) return k;
  }
  return Math.min(1, widths.length);
}

const pill =
  "text-label-xsmall leading-4 shrink-0 rounded-full border border-border bg-background px-space-2-5 py-space-1 whitespace-nowrap";

/**
 * The card's stack row (Figma `32:56`): up to three items and a "+N" pill for the rest, on one row. When the first
 * three do not fit the card's width (the 768 and 390 frames draw Basketly with two items and "+2"), the last ones
 * fold into "+N". The folded items stay readable by screen readers inside the "+N" pill. Before measuring (server
 * render) the first three show; the row never wraps, so the card height does not change.
 */
export function StackPills({ tags }: { tags: string[] }) {
  const max = Math.min(MAX_PILLS, tags.length);
  const [shown, setShown] = useState(max);
  const row = useRef<HTMLUListElement>(null);
  const probe = useRef<HTMLLIElement>(null);
  const widths = useRef<number[] | null>(null);

  useLayoutEffect(() => {
    const el = row.current;
    if (!el) return;
    // Every pill's own width, measured once while all of the first three show.
    widths.current ??= [...el.querySelectorAll<HTMLElement>('[data-slot="project-card-tag"]')].map(
      (li) => li.getBoundingClientRect().width,
    );
    const fit = () => {
      const available = el.clientWidth;
      const moreWidth = probe.current?.getBoundingClientRect().width ?? 0;
      if (!available || !widths.current) return;
      setShown(fittingPills(widths.current, moreWidth, tags.length, available));
    };
    fit();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, [tags.length]);

  const visible = tags.slice(0, shown);
  const rest = tags.slice(shown);
  return (
    <ul
      ref={row}
      data-slot="project-card-tags"
      aria-label="Stack"
      className="relative flex flex-nowrap items-start gap-space-1-5 overflow-hidden"
    >
      {visible.map((tag, i) => (
        <li key={`${tag}-${i}`} data-slot="project-card-tag" className={`${pill} text-foreground`}>
          {tag}
        </li>
      ))}
      {rest.length > 0 ? (
        <li data-slot="project-card-more" className={`${pill} text-muted-foreground`}>
          +{rest.length}
          {rest.map((tag, i) => (
            <span key={`${tag}-${i}`} className="sr-only">
              {`, ${tag}`}
            </span>
          ))}
        </li>
      ) : null}
      {/* The widest "+N" this card can need, measured off screen. */}
      <li
        ref={probe}
        aria-hidden="true"
        className={`${pill} pointer-events-none invisible absolute top-0 left-0`}
      >
        +{tags.length}
      </li>
    </ul>
  );
}
