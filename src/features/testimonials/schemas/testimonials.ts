import { z } from "zod";
import type { MediaVariant } from "@/server/db/schema";
import { LOGO_WIDTHS } from "@/shared/lib/r2-image-loader";
import { originalUploadKeySchema, uploadKeySchema } from "@/shared/lib/upload-key";
import { graphemes, normaliseQuote } from "../lib/format";

/** Field limits (TST-006, OD-233): text in code points after trimming, initials in graphemes. */
export const TESTIMONIAL_LIMITS = {
  quote: 400,
  authorName: 80,
  authorRole: 80,
  company: 80,
  initials: 3,
} as const;

/** Length in code points, so a Bengali, Arabic, CJK or emoji text is measured as typed (TST-006). */
export const codePointLength = (value: string): number => [...value].length;

/** Trimmed text of `min`..`max` code points. */
function text(min: number, max: number, label: string) {
  const base = z
    .string()
    .trim()
    .refine((value) => codePointLength(value) <= max, `Keep ${label} under ${max} characters`);
  return min > 0 ? base.refine((value) => codePointLength(value) >= min, `Enter ${label}`) : base;
}

/** The quote: every whitespace run becomes one space before the 1..400 code point check (TST-006). */
const quoteSchema = z
  .string()
  .transform(normaliseQuote)
  .refine((value) => codePointLength(value) >= 1, "Enter the quote")
  .refine(
    (value) => codePointLength(value) <= TESTIMONIAL_LIMITS.quote,
    `Keep the quote under ${TESTIMONIAL_LIMITS.quote} characters`,
  );

/** Up to three graphemes after trimming; empty means "derive from the name" (TST-006, TST-009). */
const initialsSchema = z
  .string()
  .trim()
  .refine(
    (value) => graphemes(value).length <= TESTIMONIAL_LIMITS.initials,
    `Use up to ${TESTIMONIAL_LIMITS.initials} characters`,
  );

/** A processed photo: the `-w256` WebP variant `processTestimonialMedia` returns (TST-006, TST-011). */
const AVATAR_KEY = /-w256\.webp$/;
const avatarKeySchema = uploadKeySchema.refine(
  (key) => AVATAR_KEY.test(key),
  "Upload the photo again",
);

/** The editable fields of a testimonial (TST-006). */
export const testimonialInputSchema = z.strictObject({
  quote: quoteSchema,
  authorName: text(1, TESTIMONIAL_LIMITS.authorName, "the name"),
  authorRole: text(0, TESTIMONIAL_LIMITS.authorRole, "the role"),
  company: text(0, TESTIMONIAL_LIMITS.company, "the company"),
  initials: initialsSchema,
  avatarKey: avatarKeySchema.nullable(),
  visible: z.boolean(),
});

export type TestimonialInput = z.output<typeof testimonialInputSchema>;

/** The int4 maximum: a larger version is a 400 at `version`, never a Postgres range error (500). */
const MAX_VERSION = 2_147_483_647;
const version = z.number().int().min(1).max(MAX_VERSION);

/** `PUT /api/admin/testimonials/:id` (TST-004): the fields plus the version they were read at. */
export const testimonialSaveInputSchema = z.strictObject({
  testimonial: testimonialInputSchema,
  version,
});

/** `DELETE /api/admin/testimonials/:id` (TST-005): the row's version. */
export const testimonialVersionInputSchema = z.strictObject({ version });

/**
 * `PUT /api/admin/testimonials/order` (TST-007): every id once plus `testimonials_order.version` (0 before the first
 * structural change). Ids are uuids, so a malformed one answers 400 with its path; a repeated, missing, extra or
 * foreign id reaches the service, which answers 409 `order_mismatch`, so the schema does not refuse repeats itself.
 */
export const testimonialOrderInputSchema = z.strictObject({
  ids: z.array(z.uuid()).max(500),
  version: z.number().int().min(0).max(MAX_VERSION),
});

/**
 * The stored variants of a photo (TST-011): the `-w128` and `-w256` squares (`TESTIMONIAL_AVATAR_VARIANTS`). They
 * follow from the `-w256` key, so the client sends the key only and can never point a variant at another object.
 */
export function testimonialAvatarVariants(avatarKey: string | null): MediaVariant[] {
  if (!avatarKey) return [];
  const base = avatarKey.replace(AVATAR_KEY, "");
  return LOGO_WIDTHS.map((width) => ({ key: `${base}-w${width}.webp`, width, height: width }));
}

/** Raster uploads only (TST-010): JPEG, PNG or WebP keys from the presign route; a photo is never SVG. */
export const testimonialMediaProcessInputSchema = z.strictObject({
  kind: z.literal("avatar"),
  key: originalUploadKeySchema.refine(
    (key) => /\.(?:jpg|png|webp)$/.test(key),
    "Upload a JPG, PNG or WebP image",
  ),
});

export type TestimonialMediaProcessInput = z.infer<typeof testimonialMediaProcessInputSchema>;

/** Public photo URLs (TST-002, TST-021): the `-w128` variant and the `-w256` one for 2x screens. */
export type TestimonialAvatar = { url: string; url2x: string };

/**
 * One visible testimonial as the public reads return it (TST-002 allow-list): no database id, no `version`, no
 * `updatedAt`, no upload key. `roleLine` and `initials` are the display values of TST-009.
 */
export type PublicTestimonial = {
  quote: string;
  name: string;
  role: string;
  company: string;
  roleLine: string;
  initials: string;
  avatar: TestimonialAvatar | null;
};

/** One testimonial as the admin reads it (TST-030, TST-034). */
export type AdminTestimonial = TestimonialInput & {
  id: string;
  version: number;
  position: number;
  avatar: TestimonialAvatar | null;
  /** ISO timestamp of the last save (position-only writes never move it, TST-007). */
  updatedAt: string;
};

export type AdminTestimonials = {
  items: AdminTestimonial[];
  /** `testimonials_order.version` (0 before the first structural change), sent back with a reorder (TST-007). */
  orderVersion: number;
  /** Whether photo uploads can run (TST-012). */
  storageConfigured: boolean;
  storagePublicBaseUrl: string | null;
};
