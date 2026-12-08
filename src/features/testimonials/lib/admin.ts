import type { z } from "zod";
import { LOGO_MAX_BYTES } from "@/shared/lib/r2-image-loader";
import {
  TESTIMONIAL_LIMITS,
  codePointLength,
  testimonialInputSchema,
  type AdminTestimonial,
  type TestimonialInput,
} from "../schemas/testimonials";
import { normaliseQuote } from "./format";

// Admin editor state of one testimonial (TST-034..TST-038): pure helpers shared by the sheet and its tests.

/** The sheet's form: the input fields as typed (the quote is normalised only when it is validated). */
export type TestimonialForm = z.input<typeof testimonialInputSchema>;

/** The fields in the sheet's order; the first invalid one takes focus (TST-036). */
export const TESTIMONIAL_FORM_FIELDS = [
  "quote",
  "authorName",
  "authorRole",
  "company",
  "avatarKey",
  "initials",
  "visible",
] as const satisfies readonly (keyof TestimonialForm)[];

/** A new testimonial (TST-034): empty, shown on the site, no photo. */
export function emptyTestimonialForm(): TestimonialForm {
  return {
    quote: "",
    authorName: "",
    authorRole: "",
    company: "",
    initials: "",
    avatarKey: null,
    visible: true,
  };
}

export function formFromTestimonial(item: AdminTestimonial): TestimonialForm {
  return {
    quote: item.quote,
    authorName: item.authorName,
    authorRole: item.authorRole,
    company: item.company,
    initials: item.initials,
    avatarKey: item.avatarKey,
    visible: item.visible,
  };
}

/** How many fields differ from the saved values (the leave dialog's "You changed N fields", TST-038). */
export function countDirtyFields(value: TestimonialForm, baseline: TestimonialForm): number {
  return TESTIMONIAL_FORM_FIELDS.filter((field) => value[field] !== baseline[field]).length;
}

/** The name a row, its buttons and the live region use (TST-030, TST-031, TST-085). */
export function testimonialLabel(item: { authorName: string }): string {
  return item.authorName.trim() || "Untitled testimonial";
}

/** The counter's count (TST-034): code points of the quote as it is stored (TST-006). */
export function quoteCount(quote: string): number {
  return codePointLength(normaliseQuote(quote));
}

const NEAR_LIMIT = 360;

/**
 * The polite announcement of the quote counter (TST-085): nothing below 360, one steady text from 360 (so it is read
 * once, not on every key) and another at the limit.
 */
export function quoteCounterAnnouncement(count: number): string {
  const max = TESTIMONIAL_LIMITS.quote;
  if (count >= max) return `Quote: ${max} of ${max} characters, the limit.`;
  if (count >= NEAR_LIMIT) return `Quote: nearly at the ${max} character limit.`;
  return "";
}

export type TestimonialValidation =
  { ok: true; input: TestimonialInput } | { ok: false; errors: Record<string, string> };

/** Client validation with the shared input schema (TST-036): one message per field, in the sheet's order. */
export function validateTestimonialForm(value: TestimonialForm): TestimonialValidation {
  const parsed = testimonialInputSchema.safeParse(value);
  if (parsed.success) return { ok: true, input: parsed.data };
  const found: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const key = String(issue.path[0] ?? "");
    if (key && !found[key]) found[key] = issue.message;
  }
  const errors: Record<string, string> = {};
  for (const field of TESTIMONIAL_FORM_FIELDS) if (found[field]) errors[field] = found[field];
  return { ok: false, errors };
}

/** The photo upload rule (TST-010): JPG, PNG or WebP up to 5 MB; a photo is never an SVG. */
export const TESTIMONIAL_PHOTO_RULE = {
  maxBytes: LOGO_MAX_BYTES,
  svg: false,
  typeMessage: "Use a JPG, PNG or WebP photo",
} as const;
