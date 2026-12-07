import { programLine, yearsBadge } from "../lib/format";
import type { EducationLogo, EducationType, PublicEducation } from "../schemas/education";

/**
 * One entry in `GET /api/education` (EDU-021): the allow-listed public fields plus the display strings. No database
 * id, no `version`, no `updatedAt`, no position, no upload key (the logo is its public URLs only).
 */
export type EducationPayload = {
  type: EducationType;
  degree: string;
  institution: string;
  location: string;
  /** The card badge, e.g. `2019 – 2023` (EDU-009). */
  years: string;
  /** e.g. `4-year program · Graduated 2023 · CGPA 3.50 / 4.00` (EDU-009). */
  programLine: string;
  result: string;
  logo: EducationLogo | null;
};

/**
 * The public payload of one visible entry (EDU-021). An allow-list: a field added to `PublicEducation` later never
 * reaches the API by accident. `years` and `programLine` depend on the current year, so they are derived here at
 * request time from `now` rather than stored in the long-lived cached read.
 */
export function toEducationPayload(entry: PublicEducation, now: Date): EducationPayload {
  return {
    type: entry.type,
    degree: entry.degree,
    institution: entry.institution,
    location: entry.location,
    years: yearsBadge(entry),
    programLine: programLine(entry, now),
    result: entry.result,
    logo: entry.logo ? { url: entry.logo.url, url2x: entry.logo.url2x } : null,
  };
}

/**
 * The `GET /api/education` items (EDU-021): the visible entries in order. `visible` is the cached
 * `getVisibleEducation()` answer, which went through the one visibility rule (`visibleEducation`, EDU-008).
 */
export function educationListPayload(
  visible: readonly PublicEducation[],
  now: Date,
): EducationPayload[] {
  return visible.map((entry) => toEducationPayload(entry, now));
}
