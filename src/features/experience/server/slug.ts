import { EXPERIENCE_LIMITS } from "../schemas/experience";

const FALLBACK = "role";

/** `Café Nova, Inc.` gives `cafe-nova-inc`: lowercase ASCII words joined by single hyphens (EXP-007). */
function baseSlug(company: string): string {
  const slug = company
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!slug) return FALLBACK;
  // Reserved for the list page's share image route (see experienceSlugSchema).
  return /^opengraph-image(?:-|$)/.test(slug) ? `${FALLBACK}-${slug}` : slug;
}

function truncate(slug: string, max: number): string {
  return slug.slice(0, max).replace(/-+$/g, "") || FALLBACK;
}

/**
 * A slug generated from the company (EXP-007), unique among `taken`: the first collision gets `-2`, then `-3`, and
 * the result never exceeds 80 characters.
 */
export function slugFromCompany(company: string, taken: ReadonlySet<string>): string {
  const base = truncate(baseSlug(company), EXPERIENCE_LIMITS.slug);
  if (!taken.has(base)) return base;
  for (let n = 2; ; n += 1) {
    const suffix = `-${n}`;
    const candidate = `${truncate(base, EXPERIENCE_LIMITS.slug - suffix.length)}${suffix}`;
    if (!taken.has(candidate)) return candidate;
  }
}
