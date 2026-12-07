import { registerUploadKeyReferenceSource } from "@/features/storage";
import { testimonialsReferenceUploadKey } from "./server/key-references";

// TST-013: other features' cleanups never delete a photo a testimonial holds, and the reverse.
registerUploadKeyReferenceSource("testimonials", testimonialsReferenceUploadKey);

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
export type { TestimonialFailure, TestimonialIssue } from "./server/errors";
export { visibleTestimonials } from "./lib/visibility";
export {
  avatarTint,
  countLabel,
  graphemes,
  initialsFor,
  normaliseQuote,
  roleLine,
} from "./lib/format";
