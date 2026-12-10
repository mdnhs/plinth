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

const probeText = "before:content-[attr(data-text)]";

const pill =
  "text-label-xsmall leading-4 shrink-0 rounded-full border border-border bg-background px-space-2-5 py-space-1 whitespace-nowrap";

/**
 * The card's stack row (Figma `32:56`): up to three items and a "+N" pill for the rest, on one row. When the first
 * three do not fit the card's width (the 768 and 390 frames draw Basketly with two items and "+2"), the last ones
 * fold into "+N". The folded items stay readable by screen readers inside the "+N" pill. Before measuring (server
 * render) the first three show; the row never wraps, so the card height does not change. The widths come from
 * hidden probes of the first three items and the widest "+N", measured on every fit: a changed item text (same
 * count) or a late web-font swap re-fits instead of reusing stale widths.
 */
export function StackPills({ tags }: { tags: string[] }) {
  const max = Math.min(MAX_PILLS, tags.length);
  const [shown, setShown] = useState(max);
  const row = useRef<HTMLUListElement>(null);
  const probe = useRef<HTMLLIElement>(null);
  const firstTags = tags.slice(0, max);
  // Re-run the fit when the measured texts change, not only their number.
  const measuredKey = `${tags.length}\u0000${firstTags.join("\u0000")}`;

  useLayoutEffect(() => {
    const el = row.current;
    const probes = probe.current;
    if (!el || !probes) return;
    let active = true;
    const fit = () => {
      if (!active) return;
      const available = el.clientWidth;
      const [moreProbe, ...pillProbes] = [...probes.children] as HTMLElement[];
      const widths = pillProbes.map((node) => node.getBoundingClientRect().width);
      const moreWidth = moreProbe?.getBoundingClientRect().width ?? 0;
      if (!available || widths.length === 0 || widths.some((w) => !w)) return;
      setShown(fittingPills(widths, moreWidth, tags.length, available));
    };
    fit();
    // Pills measured with a fallback font are re-measured once the web fonts are in.
    void document.fonts?.ready.then(fit);
    if (typeof ResizeObserver === "undefined")
      return () => {
        active = false;
      };
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => {
      active = false;
      observer.disconnect();
    };
    // `measuredKey` stands for `tags` (its length and first items), which `fit` reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [measuredKey]);

  const visible = tags.slice(0, shown);
  const rest = tags.slice(shown);
  return (
    <ul
      ref={row}
      data-slot="project-card-tags"
      aria-label="Stack"
      // `relative` (for the probes) stacks the row above the title link's stretched hit area: it lets clicks through,
      // so the whole card stays one link (DSN-038). The pills hold no controls.
      className="pointer-events-none relative flex flex-nowrap items-start gap-space-1-5 overflow-hidden"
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
      {/* Off-screen probes: the widest "+N" this card can need, then the first three items at their own width. */}
      <li
        ref={probe}
        aria-hidden="true"
        data-slot="project-card-tag-probes"
        className="pointer-events-none invisible absolute top-0 left-0 flex gap-space-1-5"
      >
        {/* The text is drawn by CSS (`attr(data-text)`), so the probes add nothing to the card's text content. */}
        {[`+${tags.length}`, ...firstTags].map((text, i) => (
          <span key={`${text}-${i}`} data-text={text} className={`${pill} ${probeText}`} />
        ))}
      </li>
    </ul>
  );
}
