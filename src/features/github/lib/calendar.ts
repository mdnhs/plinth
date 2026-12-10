import {
  contributionsResponseSchema,
  githubCalendarSchema,
  type GithubCalendar,
  type GithubWeek,
  type HeatLevel,
} from "../schemas/github";

/** The grid keeps at most this many Sunday-first columns (GitHub can return 54). */
export const CALENDAR_WEEKS = 53;

/** The response is not the calendar shape GitHub documents (GHB-002); the client maps it to `bad_response`. */
export class CalendarShapeError extends Error {
  constructor() {
    super("bad_response");
    this.name = "CalendarShapeError";
  }
}

const DAY_MS = 86_400_000;

/** Milliseconds of the date at UTC midnight; dates never go through local time (GHB-014). */
function utcMs(date: string): number {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d);
}

function utcDate(ms: number): { year: number; month: number; day: number } {
  const date = new Date(ms);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth(), day: date.getUTCDate() };
}

/** 0 for Sunday .. 6 for Saturday, from the `YYYY-MM-DD` string alone (GHB-014). */
export function weekdayOf(date: string): number {
  return new Date(utcMs(date)).getUTCDay();
}

/** Figma buckets (OD-265): 0, 1–3, 4–6, 7–9, 10+. */
export function levelFor(count: number): HeatLevel {
  if (count <= 0) return 0;
  if (count <= 3) return 1;
  if (count <= 6) return 2;
  if (count <= 9) return 3;
  return 4;
}

/**
 * Validates a GraphQL `contributionCalendar` answer and returns the stored model (GHB-002): days in order, one
 * column per Sunday-first week (only the first and last may be partial, GHB-014), the last 53 columns, `total` as
 * GitHub returned it and each level from `levelFor`. Throws `CalendarShapeError` on any mismatch.
 */
export function normaliseCalendar(json: unknown, login: string): GithubCalendar {
  const parsed = contributionsResponseSchema.safeParse(json);
  if (!parsed.success) throw new CalendarShapeError();
  const { totalContributions, weeks } =
    parsed.data.data.user.contributionsCollection.contributionCalendar;

  let previous: number | undefined;
  weeks.forEach((week, index) => {
    const days = week.contributionDays;
    const isEdge = index === 0 || index === weeks.length - 1;
    if (!isEdge && days.length !== 7) throw new CalendarShapeError();
    days.forEach((day, position) => {
      const ms = utcMs(day.date);
      if (previous !== undefined && ms !== previous + DAY_MS) throw new CalendarShapeError();
      // A column starts on Sunday unless it is the first (partial) one; it never wraps past Saturday.
      if (position === 0 && index > 0 && weekdayOf(day.date) !== 0) throw new CalendarShapeError();
      previous = ms;
    });
  });

  const calendar: GithubCalendar = {
    username: login,
    total: totalContributions,
    weeks: weeks.slice(-CALENDAR_WEEKS).map((week) => ({
      days: week.contributionDays.map((day) => ({
        date: day.date,
        count: day.contributionCount,
        level: levelFor(day.contributionCount),
      })),
    })),
  };
  if (!githubCalendarSchema.safeParse(calendar).success) throw new CalendarShapeError();
  return calendar;
}

/** Short English month names of the drawn labels (`34:239`..`34:250`). */
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/** Labels closer than this many columns to the previous label are dropped (GHB-062). */
const MIN_LABEL_GAP = 3;

/**
 * Month labels above the grid (GHB-062): a month is labelled on the column whose Sunday is that month's first
 * Sunday, as drawn (`Dec` over the column of 2025-12-07, `Apr` over 2026-04-05). A partial first column counts
 * from the Sunday it would start on. A label within 2 columns of the previous one is dropped.
 */
export function monthLabels(weeks: readonly GithubWeek[]): { label: string; column: number }[] {
  const labels: { label: string; column: number }[] = [];
  weeks.forEach((week, column) => {
    const first = week.days[0];
    if (!first) return;
    const sunday = utcDate(utcMs(first.date) - weekdayOf(first.date) * DAY_MS);
    if (sunday.day > 7) return;
    const previous = labels.at(-1);
    if (previous && column - previous.column < MIN_LABEL_GAP) return;
    labels.push({ label: MONTHS[sunday.month]!, column });
  });
  return labels;
}
