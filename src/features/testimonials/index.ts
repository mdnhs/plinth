import { registerTestimonialHooks } from "./server/registrations";

// The upload key reference source (TST-013), the Sections summary, the admin nav count and the Overview (TST-076,
// TST-077). No sitemap source, no SEO rule, no JSON-LD (OD-234).
registerTestimonialHooks();

export {
  PUBLIC_TESTIMONIALS_CACHE_CONTROL,
  TESTIMONIALS_MAX_BODY_BYTES,
  adminTestimonialRoutes,
  publicTestimonialRoutes,
  type TestimonialDeps,
} from "./api/testimonials-routes";
export {
  TESTIMONIAL_LIMITS,
  codePointLength,
  testimonialAvatarVariants,
  testimonialInputSchema,
  testimonialMediaProcessInputSchema,
  testimonialOrderInputSchema,
  testimonialSaveInputSchema,
  testimonialVersionInputSchema,
  type AdminTestimonial,
  type AdminTestimonials,
  type PublicTestimonial,
  type TestimonialAvatar,
  type TestimonialInput,
  type TestimonialMediaProcessInput,
} from "./schemas/testimonials";
export {
  createTestimonial,
  deleteTestimonial,
  getVisibleTestimonials,
  readAdminTestimonial,
  readAdminTestimonials,
  reorderTestimonials,
  saveTestimonial,
  type TestimonialServiceDeps,
  type TestimonialWriteDeps,
} from "./server/service";
export {
  TESTIMONIAL_PHOTO_MAX_BYTES,
  TESTIMONIAL_PHOTO_MIN_PX,
  cleanupTestimonialMedia,
  processTestimonialMedia,
  type TestimonialMediaDeps,
  type TestimonialMediaKind,
  type TestimonialMediaResult,
} from "./server/media";
export {
  readTestimonialKeys,
  testimonialKeys,
  testimonialsReferenceUploadKey,
} from "./server/key-references";
export {
  testimonialListPayload,
  toTestimonialPayload,
  type TestimonialPayload,
} from "./server/public-view";
export {
  registerTestimonialHooks,
  testimonialsNavCount,
  testimonialsSummary,
  type TestimonialHookDeps,
} from "./server/registrations";
export {
  registerTestimonialOverview,
  testimonialsOverviewSource,
  type TestimonialOverviewDeps,
} from "./server/overview";
export type { TestimonialFailure, TestimonialIssue } from "./server/errors";
export { getTestimonialsHome } from "./server/home";
export {
  TestimonialsSection,
  type TestimonialsSectionProps,
} from "./components/public/testimonials-section";
export { QuoteCard, type QuoteCardProps } from "./components/public/quote-card";
export { visibleTestimonials } from "./lib/visibility";
export {
  avatarTint,
  countLabel,
  graphemes,
  initialsFor,
  normaliseQuote,
  roleLine,
} from "./lib/format";
