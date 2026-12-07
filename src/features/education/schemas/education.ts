import { z } from "zod";
import type { EducationType, MediaVariant } from "@/server/db/schema";
import { LOGO_WIDTHS } from "@/shared/lib/r2-image-loader";
import { originalUploadKeySchema, uploadKeySchema } from "@/shared/lib/upload-key";

/** The entry types, in the order of the sheet's Type control (EDU-006, `116:5439`). */
export const educationTypes = [
  "degree",
  "course",
  "certificate",
] as const satisfies readonly EducationType[];

/** Field limits in code points (EDU-006, OD-163). */
export const EDUCATION_LIMITS = {
  degree: 120,
  institution: 120,
  location: 80,
  result: 40,
  minYear: 1950,
  /** The latest start year is the current year plus this. */
  startYearsAhead: 1,
  /** The latest end year is the current year plus this. */
  endYearsAhead: 10,
} as const;

/** The current year (UTC), read when a value is validated or formatted. */
export function currentYear(now: Date = new Date()): number {
  return now.getUTCFullYear();
}

/** Length in code points, so a Bengali, Arabic, CJK or emoji name is measured as typed (EDU-006). */
export const codePointLength = (value: string): number => [...value].length;

/** Trimmed text of `min`..`max` code points. */
function text(min: number, max: number, label: string) {
  const base = z
    .string()
    .trim()
    .refine((value) => codePointLength(value) <= max, `Keep ${label} under ${max} characters`);
  return min > 0 ? base.refine((value) => codePointLength(value) >= min, `Enter ${label}`) : base;
}

/** A processed logo: the `-w256` WebP variant `processEducationMedia` returns (EDU-006, EDU-011). */
const LOGO_KEY = /-w256\.webp$/;
const logoKeySchema = uploadKeySchema.refine((key) => LOGO_KEY.test(key), "Upload the logo again");

const year = z.number("Choose a year").int("Choose a year");

/** The editable fields of an entry (EDU-006). Text is stored as typed (trimmed). */
export const educationInputSchema = z
  .strictObject({
    type: z.enum(educationTypes, "Choose degree, course or certificate"),
    degree: text(1, EDUCATION_LIMITS.degree, "the title"),
    institution: text(1, EDUCATION_LIMITS.institution, "the institution"),
    location: text(0, EDUCATION_LIMITS.location, "the location"),
    startYear: year
      .min(EDUCATION_LIMITS.minYear, `Choose a year from ${EDUCATION_LIMITS.minYear}`)
      .refine(
        (value) => value <= currentYear() + EDUCATION_LIMITS.startYearsAhead,
        "Choose a year no later than next year",
      ),
    endYear: year
      .refine(
        (value) => value <= currentYear() + EDUCATION_LIMITS.endYearsAhead,
        `Choose a year at most ${EDUCATION_LIMITS.endYearsAhead} years ahead`,
      )
      .nullable(),
    result: text(0, EDUCATION_LIMITS.result, "the result"),
    logoKey: logoKeySchema.nullable(),
    visible: z.boolean(),
  })
  .superRefine((value, ctx) => {
    if (value.endYear !== null && value.endYear < value.startYear) {
      ctx.addIssue({
        code: "custom",
        path: ["endYear"],
        message: "The end year can't be before the start year",
      });
    }
  });

export type EducationInput = z.output<typeof educationInputSchema>;

/** `PUT /api/admin/education/:id` (EDU-004): the entry's fields plus the version they were read at. */
export const educationSaveInputSchema = z.strictObject({
  education: educationInputSchema,
  version: z.number().int().min(1),
});

/** `DELETE /api/admin/education/:id` (EDU-005): the entry's version. */
export const educationVersionInputSchema = z.strictObject({
  version: z.number().int().min(1),
});

/**
 * `PUT /api/admin/education/order` (EDU-007): every entry id once plus `education_order.version`. Ids are uuids, so a
 * malformed one answers 400 with its path and never reaches Postgres.
 */
export const educationOrderInputSchema = z.strictObject({
  ids: z
    .array(z.uuid())
    .max(500)
    .refine((ids) => new Set(ids).size === ids.length, "Each entry appears once"),
  version: z.number().int().min(0),
});

/**
 * The stored variants of a logo (EDU-011): the shared `-w128` and `-w256` squares (`LOGO_VARIANTS`). They follow
 * from the `-w256` key, so the client sends the key only and can never point a variant at another object.
 */
export function educationLogoVariants(logoKey: string | null): MediaVariant[] {
  if (!logoKey) return [];
  const base = logoKey.replace(LOGO_KEY, "");
  return LOGO_WIDTHS.map((width) => ({ key: `${base}-w${width}.webp`, width, height: width }));
}

/** Raster uploads only (EDU-010): JPEG, PNG or WebP keys from the presign route; never SVG (rasterised first). */
export const educationMediaProcessInputSchema = z.strictObject({
  kind: z.literal("logo"),
  key: originalUploadKeySchema.refine(
    (key) => /\.(?:jpg|png|webp)$/.test(key),
    "Upload a JPG, PNG or WebP image",
  ),
});

export type EducationMediaProcessInput = z.infer<typeof educationMediaProcessInputSchema>;

/** Public logo URLs (EDU-021): the `-w128` variant and the `-w256` one for 2x screens. */
export type EducationLogo = { url: string; url2x: string };

/**
 * One visible entry as the public reads return it (EDU-002, EDU-021 allow-list): no database id, no `version`, no
 * `updatedAt`, no upload key. Display strings (years, program line) are derived by `lib/format.ts`.
 */
export type PublicEducation = {
  type: EducationType;
  degree: string;
  institution: string;
  location: string;
  startYear: number;
  endYear: number | null;
  result: string;
  logo: EducationLogo | null;
};

/** One entry as the admin reads it (EDU-030, EDU-034). */
export type AdminEducation = EducationInput & {
  id: string;
  version: number;
  position: number;
  logo: EducationLogo | null;
  /** ISO timestamp of the last save. */
  updatedAt: string;
};

export type AdminEducationList = {
  items: AdminEducation[];
  /** `education_order.version` (0 before the first structural change), sent back with a reorder (EDU-007). */
  orderVersion: number;
  storageConfigured: boolean;
  storagePublicBaseUrl: string | null;
};

export type { EducationType };
