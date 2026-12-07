import type { SelectOption } from "@/features/content-editor/client";
import { LOGO_MAX_BYTES } from "@/shared/lib/r2-image-loader";
import {
  EDUCATION_LIMITS,
  currentYear,
  educationInputSchema,
  type AdminEducation,
  type EducationInput,
  type EducationType,
} from "../schemas/education";

// Admin editor state of one entry (EDU-034..EDU-038): pure helpers shared by the sheet and its tests.

/** The sheet's form: the input fields, with an unchosen start year allowed while editing. */
export type EducationForm = Omit<EducationInput, "startYear"> & { startYear: number | null };

/** The fields in the sheet's order; the first invalid one takes focus (EDU-036). */
export const EDUCATION_FORM_FIELDS = [
  "type",
  "degree",
  "institution",
  "logoKey",
  "location",
  "startYear",
  "endYear",
  "result",
  "visible",
] as const satisfies readonly (keyof EducationForm)[];

/** A new entry (OD-158, OD-163): a degree, shown on the site, no start year chosen, ongoing ("Present"). */
export function emptyEducationForm(): EducationForm {
  return {
    type: "degree",
    degree: "",
    institution: "",
    location: "",
    startYear: null,
    endYear: null,
    result: "",
    logoKey: null,
    visible: true,
  };
}

export function formFromEntry(entry: AdminEducation): EducationForm {
  return {
    type: entry.type,
    degree: entry.degree,
    institution: entry.institution,
    location: entry.location,
    startYear: entry.startYear,
    endYear: entry.endYear,
    result: entry.result,
    logoKey: entry.logoKey,
    visible: entry.visible,
  };
}

/** How many fields differ from the saved values (the leave dialog's "You changed N fields", EDU-038). */
export function countDirtyFields(value: EducationForm, baseline: EducationForm): number {
  return EDUCATION_FORM_FIELDS.filter((field) => value[field] !== baseline[field]).length;
}

const TYPE_LABELS: Record<EducationType, string> = {
  degree: "Degree",
  course: "Course",
  certificate: "Certificate",
};

/** The Type options and the title field's label, which follows the type (OD-162). */
export function degreeLabel(type: EducationType): string {
  return TYPE_LABELS[type];
}

export const TYPE_OPTIONS = (Object.keys(TYPE_LABELS) as EducationType[]).map((value) => ({
  value,
  label: TYPE_LABELS[value],
}));

const yearOption = (year: number): SelectOption => ({ value: String(year), label: String(year) });

/** Start year (OD-163): next year down to 1950, after the "Choose a year" placeholder of a new entry. */
export function startYearOptions(now: Date = new Date()): SelectOption[] {
  const options: SelectOption[] = [{ value: "", label: "Choose a year" }];
  for (
    let year = currentYear(now) + EDUCATION_LIMITS.startYearsAhead;
    year >= EDUCATION_LIMITS.minYear;
    year--
  )
    options.push(yearOption(year));
  return options;
}

/**
 * End year (OD-163): "Present", then ten years ahead down to the start year (1950 without one). A stored end year
 * below a newly chosen start stays listed, so the select shows the value its error is about.
 */
export function endYearOptions(
  startYear: number | null,
  endYear: number | null,
  now: Date = new Date(),
): SelectOption[] {
  const lowest = startYear ?? EDUCATION_LIMITS.minYear;
  const options: SelectOption[] = [{ value: "", label: "Present" }];
  for (let year = currentYear(now) + EDUCATION_LIMITS.endYearsAhead; year >= lowest; year--)
    options.push(yearOption(year));
  if (endYear !== null && endYear < lowest) options.push(yearOption(endYear));
  return options;
}

/** The name a row, its buttons and the live region use (EDU-030, EDU-031). */
export function entryLabel(entry: { degree: string }): string {
  return entry.degree.trim() || "Untitled entry";
}

export type EducationValidation =
  { ok: true; input: EducationInput } | { ok: false; errors: Record<string, string> };

/** Client validation with the shared input schema (EDU-036): one message per field, in the sheet's order. */
export function validateEducationForm(value: EducationForm): EducationValidation {
  const parsed = educationInputSchema.safeParse(value);
  if (parsed.success) return { ok: true, input: parsed.data };
  const found: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const key = String(issue.path[0] ?? "");
    if (key && !found[key]) found[key] = issue.message;
  }
  const errors: Record<string, string> = {};
  for (const field of EDUCATION_FORM_FIELDS) if (found[field]) errors[field] = found[field];
  return { ok: false, errors };
}

/** The institution logo upload rule (EDU-010, OD-94): raster up to 5 MB, an SVG is rasterised first. */
export const EDUCATION_LOGO_RULE = {
  maxBytes: LOGO_MAX_BYTES,
  svg: true,
  typeMessage: "Use an SVG, PNG, JPG or WebP logo",
} as const;
