import type { ReactNode } from "react";

/** The scroller's accessible name at every width (GHB-064). */
export const SCROLLER_LABEL = "Contribution calendar, scroll for earlier weeks";

/**
 * The band of the card that holds the 792px calendar (GHB-064, OD-271). It spans the card's padding box (the drawn
 * card clips the grid at its border: at 390 the grid starts at x -461, at 768 at -107) and puts the 18px card padding
 * back inside. `direction: rtl` starts a wider-than-the-card calendar at its right end, the latest weeks, without any
 * script (so no client island and nothing to hydrate); `margin-right: auto` keeps it left-aligned where it fits, as
 * at 1440 and 1920. The ready card makes it a focusable, labelled region scrollable by touch and the arrow keys; the
 * loading card only clips. The scrollbar is hidden as drawn.
 */
export function CalendarViewport({
  scrollable,
  children,
}: {
  scrollable: boolean;
  children: ReactNode;
}) {
  const band =
    "-mx-[18px] w-[calc(100%+36px)] shrink-0 [direction:rtl] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";
  const inner = "mr-auto flex w-max flex-col gap-space-3 px-[18px] [direction:ltr]";
  if (!scrollable) {
    return (
      <div data-slot="github-viewport" className={`${band} overflow-hidden`}>
        <div className={inner}>{children}</div>
      </div>
    );
  }
  return (
    <div
      role="region"
      aria-label={SCROLLER_LABEL}
      // A keyboard user scrolls the calendar with the arrow keys (GHB-064).
      tabIndex={0}
      data-slot="github-scroller"
      // Lenis (the page's smooth scroll) leaves a horizontal-dominant wheel or trackpad swipe here native, so it scrolls
      // the calendar (DSN-114); vertical input stays with Lenis so a native scroll never fights its animation.
      data-lenis-x
      // The card clips outside the band, so the focus ring is an inset outline drawn over the cells.
      className={`${band} overflow-x-auto overflow-y-hidden overscroll-x-contain outline-none focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-solid focus-visible:outline-ring`}
    >
      <div className={inner}>{children}</div>
    </div>
  );
}
