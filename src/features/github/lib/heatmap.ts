import type { GithubDay, GithubWeek, HeatLevel } from "../schemas/github";
import { CALENDAR_WEEKS, monthLabels, weekdayOf } from "./calendar";
import { contributionsLine } from "./format";

/** The drawn cell (`34:252`): 12px square, 3px apart, so one column or row every 15px (GHB-061). */
export const HEAT_CELL = 12;
export const HEAT_GAP = 3;
export const HEAT_PITCH = HEAT_CELL + HEAT_GAP;
/** Days per column, Sunday on top (GHB-014). */
export const HEAT_ROWS = 7;
/** The drawn grid `34:251`: 53 columns x 7 rows = 792 x 102. */
export const HEAT_GRID_WIDTH = CALENDAR_WEEKS * HEAT_PITCH - HEAT_GAP;
export const HEAT_GRID_HEIGHT = HEAT_ROWS * HEAT_PITCH - HEAT_GAP;

/** One column of the grid: seven weekday slots, `null` where a partial week has no day (GHB-014). */
export type HeatColumn = (GithubDay | null)[];

/**
 * The 53 x 7 grid of the public card (GHB-061): one column per stored week in order, each day in its weekday slot
 * (taken from the `YYYY-MM-DD` string alone), so a partial first week leaves its top slots empty and a partial last
 * week its bottom slots. Fewer than 53 weeks are padded with empty columns on the left, so the latest week always
 * sits in the last column, as GitHub draws it.
 */
export function heatmapColumns(weeks: readonly GithubWeek[]): HeatColumn[] {
  const columns = weeks.slice(-CALENDAR_WEEKS).map((week) => {
    const slots: HeatColumn = Array.from({ length: HEAT_ROWS }, () => null);
    for (const day of week.days) slots[weekdayOf(day.date)] = day;
    return slots;
  });
  const padding = Array.from({ length: CALENDAR_WEEKS - columns.length }, () =>
    Array.from({ length: HEAT_ROWS }, () => null),
  );
  return [...padding, ...columns];
}

/** The month labels with their x inside the 792px row (GHB-062), on the padded columns of `heatmapColumns`. */
export function monthLabelPositions(weeks: readonly GithubWeek[]): { label: string; x: number }[] {
  const kept = weeks.slice(-CALENDAR_WEEKS);
  const offset = CALENDAR_WEEKS - kept.length;
  return monthLabels(kept).map(({ label, column }) => ({
    label,
    x: (column + offset) * HEAT_PITCH,
  }));
}

/**
 * The cell fill of each level (GHB-061). L0 is drawn with the `muted` variable in every cell and legend swatch of
 * `34:251` / `34:623` (equal to `chart-heat-0` in Light; `chart-heat-0` has no Dark value in the file: `docs/figma-design/tokens-extra.md`);
 * L1..L4 are `chart-heat-1..4`, which follow the accent and have their own Dark ramp.
 */
export const HEAT_FILL: Record<HeatLevel, string> = {
  0: "bg-muted",
  1: "bg-chart-heat-1",
  2: "bg-chart-heat-2",
  3: "bg-chart-heat-3",
  4: "bg-chart-heat-4",
};

/** The grid's accessible name (GHB-063): the footer line plus "on GitHub". */
export function heatmapLabel(total: number): string {
  return `${contributionsLine(total)} on GitHub`;
}
