import { cacheLife, cacheTag } from "next/cache";
import { cacheTags } from "@/server/cache";
import { testimonialListPayload, type TestimonialPayload } from "./public-view";
import { getVisibleTestimonials } from "./service";

/**
 * The home Testimonials section data (TST-060, TST-022, TST-064): the cached visible read (TST-008) as the
 * `GET /api/testimonials` payload, so the page and the API format alike. Cached and tagged like
 * `getVisibleTestimonials` (`testimonials` and `site-settings`, the photo base): a write reaches `/` without a
 * redeploy and `/` stays prerendered.
 */
export async function getTestimonialsHome(): Promise<TestimonialPayload[]> {
  "use cache";
  cacheTag(cacheTags.testimonials, cacheTags.siteSettings);
  cacheLife("max");
  return testimonialListPayload(await getVisibleTestimonials());
}
