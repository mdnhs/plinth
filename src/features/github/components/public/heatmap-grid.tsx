import type { CSSProperties } from "react";
import { InViewBox } from "@/shared/ui/motion-in";
import type { GithubWeek } from "../../schemas/github";
import { HEAT_FILL, heatmapColumns, heatmapLabel } from "../../lib/heatmap";

/**
 * The contribution grid `34:251` (792x102): 53 Sunday-first columns of 7 slots, 12px cells 3px apart with `radius-xs`,
 * each day filled by its level (GHB-061). One `role="img"` element named by the total (GHB-063); the cells are
 * `aria-hidden` and carry `data-date` / `data-level`; a partial week's missing days are empty slots. No tooltip
 * (OD-272). The wrapper is a client island (it only adds `data-in-view`); the cells stay server-rendered.
 */
export function HeatmapGrid({ weeks, total }: { weeks: readonly GithubWeek[]; total: number }) {
  return (
    <InViewBox
      role="img"
      aria-label={heatmapLabel(total)}
      data-slot="heatmap-grid"
      className="grid h-[102px] w-[792px] grid-flow-col grid-rows-[repeat(7,12px)] auto-cols-[12px] gap-[3px]"
    >
      {heatmapColumns(weeks).flatMap((column, x) =>
        column.map((day, y) =>
          day ? (
            <span
              key={`${x}-${y}`}
              aria-hidden="true"
              data-slot="heatmap-cell"
              data-date={day.date}
              data-level={day.level}
              className={`size-3 rounded-xs ${HEAT_FILL[day.level]}`}
              style={{ "--col": x } as CSSProperties}
            />
          ) : (
            <span
              key={`${x}-${y}`}
              aria-hidden="true"
              data-slot="heatmap-cell"
              className="size-3"
            />
          ),
        ),
      )}
    </InViewBox>
  );
}
