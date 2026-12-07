import type { PublicTestimonial, TestimonialAvatar } from "../schemas/testimonials";

/**
 * One testimonial in `GET /api/testimonials` and on the home section (TST-021): the allow-listed public fields. No
 * database id, no `version`, no `updatedAt`, no position, no upload key (the photo is its public URLs only).
 */
export type TestimonialPayload = {
  quote: string;
  name: string;
  role: string;
  company: string;
  /** "Role · Company", the part that is set, or "" (TST-009). */
  roleLine: string;
  /** The display initials (TST-009): the override, else derived from the name. */
  initials: string;
  avatar: TestimonialAvatar | null;
};

/**
 * The public payload of one visible testimonial (TST-021). An allow-list: a field added to `PublicTestimonial`
 * later never reaches the API by accident.
 */
export function toTestimonialPayload(t: PublicTestimonial): TestimonialPayload {
  return {
    quote: t.quote,
    name: t.name,
    role: t.role,
    company: t.company,
    roleLine: t.roleLine,
    initials: t.initials,
    avatar: t.avatar ? { url: t.avatar.url, url2x: t.avatar.url2x } : null,
  };
}

/**
 * The `GET /api/testimonials` items (TST-021): the visible testimonials in order. `visible` is the cached
 * `getVisibleTestimonials()` answer, which went through the one visibility rule (`visibleTestimonials`, TST-008).
 */
export function testimonialListPayload(
  visible: readonly PublicTestimonial[],
): TestimonialPayload[] {
  return visible.map(toTestimonialPayload);
}
