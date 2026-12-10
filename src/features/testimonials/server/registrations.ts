import { registerAdminNavCount, type AdminNavCount } from "@/features/admin-shell";
import {
  registerSectionPresence,
  registerSectionSummary,
  type SectionSummary,
} from "@/features/sections";
import { registerUploadKeyReferenceSource } from "@/features/storage";
import { countLabel } from "../lib/format";
import { visibleTestimonials } from "../lib/visibility";
import type { AdminTestimonial, AdminTestimonials } from "../schemas/testimonials";
import { testimonialsReferenceUploadKey } from "./key-references";
import { getTestimonialsHome } from "./home";
import { registerTestimonialOverview, type TestimonialOverviewDeps } from "./overview";
import type { TestimonialPayload } from "./public-view";
import { readAdminTestimonials } from "./service";

export type TestimonialHookDeps = {
  /** Every testimonial, shown or hidden (default: the uncached admin read; the counts go through TST-008). */
  readAdmin?: () => Promise<AdminTestimonials>;
  /** The home section's items (default: the cached home read): the section presence (PGS-063). */
  readHome?: () => Promise<TestimonialPayload[]>;
  /** The admin Overview source's reads (TST-077). */
  overview?: TestimonialOverviewDeps;
};

/** The Sections row line (TST-076, `91:1592`): "1 quote" / "N quotes" over the visible testimonials. */
export function testimonialsSummary(items: readonly AdminTestimonial[]): SectionSummary {
  return { text: countLabel(visibleTestimonials(items).length) };
}

/**
 * The sidebar count and the mobile Content row (TST-076, OD-235): the visible count with the line "N quotes". Left
 * out with no visible testimonial.
 */
export function testimonialsNavCount(items: readonly AdminTestimonial[]): AdminNavCount | null {
  const count = visibleTestimonials(items).length;
  return count > 0 ? { count, summary: countLabel(count) } : null;
}

/**
 * Plugs Testimonials into the other slices (TST-013, TST-076, TST-077): the upload key reference source, the
 * Sections summary, the admin nav count (sidebar and mobile Content row) and the admin Overview. Every count goes
 * through `visibleTestimonials` (TST-008). No sitemap source, no SEO rule and no JSON-LD (OD-234).
 */
export function registerTestimonialHooks(deps: TestimonialHookDeps = {}): void {
  const readAdmin = deps.readAdmin ?? (() => readAdminTestimonials());
  const readHome = deps.readHome ?? getTestimonialsHome;

  // TST-013: other features' cleanups never delete a photo a testimonial holds, and the reverse.
  registerUploadKeyReferenceSource("testimonials", testimonialsReferenceUploadKey);
  registerSectionSummary("testimonials", async () =>
    testimonialsSummary((await readAdmin()).items),
  );
  // The home page renders the section while a testimonial is visible (PGS-063, TST-060), the same read as the
  // section; `inNav: false` keeps it out of the navbar and the footer menu (TST-027).
  registerSectionPresence("testimonials", async () => (await readHome()).length > 0);
  registerAdminNavCount("/admin/testimonials", async () =>
    testimonialsNavCount((await readAdmin()).items),
  );
  // Published items, drafts, the "2+ testimonials" check and activity on /admin (TST-077).
  registerTestimonialOverview(deps.overview);
}
