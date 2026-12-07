import type { PublicEducation } from "../schemas/education";

/**
 * The home page's Education JSON-LD (EDU-075, OD-168): one `ItemList` of `EducationalOccupationalCredential` items in
 * the section order. `entries` is the cached `getVisibleEducation()` answer, which went through the one visibility
 * rule (`visibleEducation`, EDU-008), so a hidden entry is never here. `dateCreated` is the end year only once it is
 * not after the current year of `now`. `null` when no entry is visible (the page then
 * renders no block). Empty values are left out rather than written as empty strings; the page renders the result
 * through the SEO feature's `JsonLd`, which escapes `<`, `>` and `&` so no name can close the script tag.
 */
export function educationJsonLd(
  entries: readonly Pick<
    PublicEducation,
    "type" | "degree" | "institution" | "location" | "endYear"
  >[],
  now: Date = new Date(),
): Record<string, unknown> | null {
  if (entries.length === 0) return null;
  const year = now.getUTCFullYear();
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: entries.map((entry, index) => ({
      "@type": "ListItem",
      position: index + 1,
      item: {
        "@type": "EducationalOccupationalCredential",
        name: entry.degree,
        credentialCategory: entry.type,
        recognizedBy: {
          "@type": "EducationalOrganization",
          name: entry.institution,
          ...(entry.location.trim() ? { address: entry.location.trim() } : {}),
        },
        // A credential is not issued in the future: an expected end year ("Expected 2027") gives no date.
        ...(entry.endYear !== null && entry.endYear <= year
          ? { dateCreated: String(entry.endYear) }
          : {}),
      },
    })),
  };
}
