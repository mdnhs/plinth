import type { GithubCalendar } from "../../schemas/github";
import { contributionsLine } from "../../lib/format";
import { monthLabelPositions } from "../../lib/heatmap";
import { CalendarViewport } from "./calendar-viewport";
import { HeatmapGrid } from "./heatmap-grid";
import { HeatmapLegend } from "./heatmap-legend";

/** The card frame shared by the ready and loading cards (`34:237`, `56:376`): padding 18/18/16, gap 12, radius-xl. */
export const CARD_CLASSES =
  "flex w-full flex-col gap-space-3 overflow-hidden rounded-xl border border-border bg-card px-[18px] pt-[18px] pb-space-4";

/**
 * The ready card (GHB-061, `34:237` at 1920 / 1440, `65:3627` at 768, `65:1731` at 390): a `figure` with the month
 * labels (`34:238`, Label/XSmall `foreground`, decorative) and the grid in the calendar viewport, then the footer as
 * the `figcaption` (GHB-063): the total line (Label/Small `foreground`, "1045" ungrouped as drawn, OD-267) and the
 * legend, which wraps under the total 8px below at 390 (`65:2112`).
 */
export function ContributionCard({ calendar }: { calendar: GithubCalendar }) {
  return (
    <figure data-slot="contribution-card" className={CARD_CLASSES}>
      <CalendarViewport scrollable>
        <div
          aria-hidden="true"
          data-slot="month-labels"
          className="relative h-4 w-[792px] text-label-xsmall text-foreground"
        >
          {monthLabelPositions(calendar.weeks).map(({ label, x }) => (
            <span
              key={`${label}-${x}`}
              data-slot="month-label"
              className="absolute top-0 whitespace-nowrap"
              style={{ left: `${x}px` }}
            >
              {label}
            </span>
          ))}
        </div>
        <HeatmapGrid weeks={calendar.weeks} total={calendar.total} />
      </CalendarViewport>
      <figcaption
        data-slot="github-footer"
        className="flex w-full flex-wrap items-center justify-between gap-y-space-2"
      >
        <span
          data-slot="github-total"
          className="text-label-small whitespace-nowrap text-foreground"
        >
          {contributionsLine(calendar.total)}
        </span>
        <HeatmapLegend />
      </figcaption>
    </figure>
  );
}
