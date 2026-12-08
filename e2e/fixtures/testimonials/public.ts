// The drawn home testimonials (OD-238): the three cards of `125:356` (quotes `125:360`, `125:370`, `125:380`; names
// "Teammate name", "Teammate name", "Client name"; roles and companies as drawn; the initials overrides HS, PD, PO),
// the same rows as the admin fixture, plus a hidden fourth for the page-vs-API comparison (TST-022). Test fixture only
// (never seeded or shipped); photos are generated rasters, never a real person.
import { ADMIN_TESTIMONIALS, type FixtureTestimonial } from "./admin";

export const PUBLIC_TESTIMONIALS: FixtureTestimonial[] = ADMIN_TESTIMONIALS.map((row) =>
  structuredClone(row),
);

/** A hidden testimonial: never on `/`, in the API or in a count (TST-008, TST-065). */
export const HIDDEN_TESTIMONIAL: FixtureTestimonial = {
  quote: "A hidden quote that must never reach the public page.",
  authorName: "Hidden Person",
  authorRole: "Secret Role",
  company: "Nowhere Inc",
  initials: "",
  avatarKey: null,
  avatarVariants: [],
  visible: false,
};

/** The drawn three with the hidden one second, so the visible order skips it (TST-022). */
export const WITH_HIDDEN: FixtureTestimonial[] = [
  PUBLIC_TESTIMONIALS[0]!,
  HIDDEN_TESTIMONIAL,
  ...PUBLIC_TESTIMONIALS.slice(1),
];

/** A Bengali name and quote (fictional), for the unclipped-text checks (TST-062, TST-086). */
export const BENGALI_TESTIMONIAL: FixtureTestimonial = {
  quote:
    "রাফি আমাদের পুরো দলের কাজের ধারা সহজ করে দিয়েছে। কোড রিভিউ দ্রুত হয়েছে, আর ভুল অনেক কমে গেছে।",
  authorName: "রাফি করিম",
  authorRole: "প্রকৌশল প্রধান",
  company: "হ্যালসিয়ন",
  initials: "",
  avatarKey: null,
  avatarVariants: [],
  visible: true,
};

/** `n` shown testimonials for the undrawn counts (TST-063): the drawn three repeated, the names numbered. */
export function countFixture(n: number): FixtureTestimonial[] {
  return Array.from({ length: n }, (_, i) => ({
    ...structuredClone(PUBLIC_TESTIMONIALS[i % 3]!),
    authorName: `Person ${i + 1}`,
    initials: `P${i + 1}`,
  }));
}
