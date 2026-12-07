import type { EducationType } from "@/server/db/schema";

// Display strings of an entry (EDU-009, OD-160, OD-161, OD-163). Pure: the current year comes in as `now`, so a
// page and the API format alike.

type Years = { startYear: number; endYear: number | null };

function joinYears({ startYear, endYear }: Years, dash: string): string {
  if (endYear === null) return `${startYear} ${dash} Present`;
  if (endYear === startYear) return String(startYear);
  return `${startYear} ${dash} ${endYear}`;
}

/**
 * The public card's badge: `2019 – 2023` (spaced en dash, as drawn in `2019:2541` and every home frame),
 * `2024 – Present`, or `2023` for one year. Also the `years` of `GET /api/education` (EDU-021).
 */
export function yearsBadge(entry: Years): string {
  return joinYears(entry, "–");
}

/** The admin list's years: `2019 – 2023` (en dash, as drawn in `97:3169`), `2024 – Present`, or `2023`. */
export function adminYears(entry: Years): string {
  return joinYears(entry, "–");
}

const COMPLETED: Record<EducationType, string> = {
  degree: "Graduated",
  course: "Completed",
  certificate: "Issued",
};

const PREFIX: Record<EducationType, string | null> = {
  degree: null,
  course: "Course",
  certificate: "Certificate",
};

/**
 * The program line (OD-160): a degree reads `<N>-year program · Graduated <end>` (`Expected <end>` for an end year
 * after the current one, `In progress` while ongoing; the length is left out under one year), a course
 * `Course · Completed <end>`, a certificate `Certificate · Issued <end>`. A non-empty result is appended (OD-161).
 */
export function programLine(
  entry: Years & { type: EducationType; result: string },
  now: Date = new Date(),
): string {
  const { type, startYear, endYear } = entry;
  const parts: string[] = [];
  const prefix = PREFIX[type];
  if (prefix) parts.push(prefix);
  if (endYear === null) {
    parts.push("In progress");
  } else {
    const length = endYear - startYear;
    if (type === "degree" && length >= 1) parts.push(`${length}-year program`);
    const done = endYear <= now.getUTCFullYear();
    parts.push(`${done ? COMPLETED[type] : "Expected"} ${endYear}`);
  }
  const result = entry.result.trim();
  if (result) parts.push(result);
  return parts.join(" · ");
}

/** `Institution · Location`, or the institution alone when the location is empty. */
export function institutionLine(entry: { institution: string; location: string }): string {
  const location = entry.location.trim();
  return location ? `${entry.institution} · ${location}` : entry.institution;
}
