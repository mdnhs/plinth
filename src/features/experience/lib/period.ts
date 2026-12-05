const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

function parseMonth(value: string): { year: number; month: number } {
  const [year, month] = value.split("-").map(Number);
  return { year: year ?? 0, month: month ?? 1 };
}

/** The `YYYY-MM` month of `now` in UTC (the same on the server and in tests). */
function currentMonth(now: Date): string {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** `2024-03` gives `Mar 2024` (fixed English month names, so SSR output never depends on the server locale). */
export function formatMonth(value: string): string {
  const { year, month } = parseMonth(value);
  return `${MONTHS[month - 1] ?? ""} ${year}`;
}

/** Months from start to end, both included (OD-108): March to June is 4. */
export function inclusiveMonths(start: string, end: string): number {
  const a = parseMonth(start);
  const b = parseMonth(end);
  return Math.max(1, (b.year - a.year) * 12 + (b.month - a.month) + 1);
}

/** `Mar 2024 – Jun 2025`, or `Sep 2026 – Present` for a current role (EXP-062); only the duration needs `now`. */
export function formatPeriod(start: string, end: string | null, isCurrent: boolean): string {
  const to = isCurrent || !end ? "Present" : formatMonth(end);
  return `${formatMonth(start)} – ${to}`;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** `4 mos`, `1 yr`, `1 yr 2 mos`, `2 yrs 9 mos` (OD-108); a current role counts up to the month of `now`. */
export function formatDuration(
  start: string,
  end: string | null,
  isCurrent: boolean,
  now: Date,
): string {
  const total = inclusiveMonths(start, isCurrent || !end ? currentMonth(now) : end);
  const years = Math.floor(total / 12);
  const months = total % 12;
  const parts: string[] = [];
  if (years > 0) parts.push(plural(years, "yr", "yrs"));
  if (months > 0) parts.push(plural(months, "mo", "mos"));
  return parts.join(" ");
}
