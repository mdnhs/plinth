import type { SeoRuleOutcome } from "@/features/seo";
import type { PublicExperience } from "../schemas/experience";

export const EXPERIENCE_GALLERY_ALT_RULE_ID = "experience-gallery-alt";

/**
 * EXP-077 (Figma issue row `2088:16750`): published gallery images without a caption have no alt text. The detail
 * names each company with its count, in public order.
 */
export function experienceGalleryAltRule(roles: readonly PublicExperience[]): SeoRuleOutcome {
  const perCompany = roles
    .map((role) => ({
      company: role.company,
      missing: role.gallery.filter((photo) => photo.caption.trim() === "").length,
    }))
    .filter((entry) => entry.missing > 0);
  const total = perCompany.reduce((sum, entry) => sum + entry.missing, 0);
  const names = perCompany.map((entry) => `${entry.company} (${entry.missing})`).join(", ");
  return {
    id: EXPERIENCE_GALLERY_ALT_RULE_ID,
    passed: total === 0,
    severity: "warning",
    title:
      total === 1 ? "1 gallery image has no alt text" : `${total} gallery images have no alt text`,
    detail: names
      ? `Helps image search and screen readers. ${names}.`
      : "Helps image search and screen readers.",
    fixHref: "/admin/experience",
    fixLabel: "Add alt text",
  };
}
