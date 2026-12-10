/**
 * The drawn contribution calendar of `34:251` (file `bzm1eqfWbHOL4v1d5t1ezK`, read 2026-12-10 with `get_metadata`):
 * one string per column (Sunday first), one digit per cell, the digit being the level in the layer name
 * `<date> · L<level>`. The first cell is `2025-11-23` (a Sunday), the last `2026-11-23`; the last column holds two
 * days. The footer draws a total of 1045.
 */
export const FIGMA_LEVEL_COLUMNS = [
  "0121114",
  "1110231",
  "0111021",
  "3201031",
  "1110043",
  "2222110",
  "0210111",
  "0104104",
  "0211412",
  "0121220",
  "0021111",
  "0412123",
  "1131412",
  "3223110",
  "0122011",
  "0211300",
  "0111230",
  "1310102",
  "0021110",
  "2114121",
  "2011114",
  "2211110",
  "0111020",
  "0111334",
  "2111324",
  "0223024",
  "4010111",
  "0211120",
  "4212311",
  "0212210",
  "0212102",
  "2121012",
  "4102110",
  "0333202",
  "0201230",
  "3411300",
  "1111222",
  "0224100",
  "4411420",
  "0032323",
  "0101112",
  "2112212",
  "2112110",
  "2021010",
  "0300123",
  "1021010",
  "0121022",
  "0311240",
  "2112112",
  "2121110",
  "2231110",
  "0243210",
  "31",
] as const;

export const FIGMA_FIRST_DATE = "2025-11-23";
export const FIGMA_LAST_DATE = "2026-11-23";
export const FIGMA_TOTAL = 1045;
export const FIGMA_LOGIN = "alexrivera";

/** The drawn month labels `34:239`..`34:250`: name and x in the 15px column pitch (12px cell plus 3px gap). */
export const FIGMA_MONTH_LABELS = [
  { label: "Dec", x: 30 },
  { label: "Jan", x: 90 },
  { label: "Feb", x: 150 },
  { label: "Mar", x: 210 },
  { label: "Apr", x: 285 },
  { label: "May", x: 345 },
  { label: "Jun", x: 420 },
  { label: "Jul", x: 480 },
  { label: "Aug", x: 540 },
  { label: "Sep", x: 615 },
  { label: "Oct", x: 675 },
  { label: "Nov", x: 735 },
] as const;

const DAY_MS = 86_400_000;

function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Lowest count of each level's bucket (0, 1–3, 4–6, 7–9, 10+). */
const BUCKET_MIN = [0, 1, 4, 7, 10] as const;
const BUCKET_MAX = [0, 3, 6, 9, Number.POSITIVE_INFINITY] as const;

/**
 * Per-day counts consistent with the drawing: every count lies in its cell's bucket and they add up to the drawn
 * total, so the fixture's `totalContributions` (1045) is also the sum of its days.
 */
export function figmaDays(): { date: string; count: number; level: number }[] {
  const levels = FIGMA_LEVEL_COLUMNS.join("").split("").map(Number);
  const counts: number[] = levels.map((level) => BUCKET_MIN[level]!);
  let remaining = FIGMA_TOTAL - counts.reduce((a, b) => a + b, 0);
  for (let i = 0; remaining > 0 && i < counts.length; i += 1) {
    const room = Math.min(BUCKET_MAX[levels[i]!]! - counts[i]!, remaining);
    counts[i]! += room;
    remaining -= room;
  }
  if (remaining !== 0) throw new Error("the drawn levels cannot add up to the drawn total");
  return levels.map((level, i) => ({
    date: addDays(FIGMA_FIRST_DATE, i),
    count: counts[i]!,
    level,
  }));
}

type Day = { date: string; contributionCount: number };

/** GitHub's `contributionCalendar` shape for a list of consecutive days, split into Sunday-first weeks. */
export function calendarResponse(
  days: { date: string; count: number }[],
  total: number,
  login = FIGMA_LOGIN,
): unknown {
  const weeks: { contributionDays: Day[] }[] = [];
  for (const day of days) {
    const weekday = new Date(`${day.date}T00:00:00Z`).getUTCDay();
    if (weeks.length === 0 || weekday === 0) weeks.push({ contributionDays: [] });
    weeks.at(-1)!.contributionDays.push({ date: day.date, contributionCount: day.count });
  }
  return {
    data: {
      user: {
        login,
        contributionsCollection: { contributionCalendar: { totalContributions: total, weeks } },
      },
    },
  };
}

/** The Figma calendar as GitHub would return it. */
export function figmaResponse(): unknown {
  return calendarResponse(figmaDays(), FIGMA_TOTAL);
}

/** `count` consecutive days from `first`, every day with `perDay` contributions. */
export function uniformDays(
  first: string,
  count: number,
  perDay: number,
): { date: string; count: number }[] {
  return Array.from({ length: count }, (_, i) => ({ date: addDays(first, i), count: perDay }));
}
