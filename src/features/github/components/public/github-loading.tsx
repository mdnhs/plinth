import { CALENDAR_WEEKS } from "../../lib/calendar";
import { HEAT_ROWS } from "../../lib/heatmap";
import { CalendarViewport } from "./calendar-viewport";
import { CARD_CLASSES } from "./contribution-card";

const CELLS = CALENDAR_WEEKS * HEAT_ROWS;

/**
 * The loading frame `56:374` (card `56:376`): the 53 x 7 muted skeleton grid `56:377` (no month labels) and the
 * footer `56:749` with two muted 12px bars (200 and 120 wide, radius-md) at its ends: no counts, no legend (GHB-065).
 * Shown for a saved username with nothing fetched yet (OD-269); at 768 and 390 (not drawn) the skeleton is clipped
 * at the content width with the latest weeks in view, as the ready card. The drawn frame has no text, so the card is
 * a polite status whose visually hidden text (the spec's GHB-065 copy) tells assistive tech what the skeleton means.
 * A server component.
 */
export const LOADING_STATUS = "Loading contributions";

export function GithubLoading() {
  return (
    <div
      data-slot="github-loading"
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={CARD_CLASSES}
    >
      <span className="sr-only">{LOADING_STATUS}</span>
      <CalendarViewport scrollable={false}>
        <div
          aria-hidden="true"
          data-slot="heatmap-skeleton"
          className="grid h-[102px] w-[792px] grid-flow-col grid-rows-[repeat(7,12px)] auto-cols-[12px] gap-[3px]"
        >
          {Array.from({ length: CELLS }, (_, i) => (
            <span key={i} data-slot="skeleton-cell" className="size-3 rounded-xs bg-muted" />
          ))}
        </div>
      </CalendarViewport>
      <div
        aria-hidden="true"
        data-slot="github-footer"
        className="flex w-full items-start justify-between"
      >
        <span data-slot="skeleton-bar" className="h-3 w-[200px] rounded-md bg-muted skeleton-shimmer" />
        <span data-slot="skeleton-bar" className="h-3 w-[120px] rounded-md bg-muted skeleton-shimmer" />
      </div>
    </div>
  );
}
