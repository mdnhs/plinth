import { PROJECT_LIMITS } from "../schemas/project";

const FALLBACK = "project";

/** `Café Nova, Inc.` gives `cafe-nova-inc`: lowercase ASCII words joined by single hyphens (PRJ-008). */
function baseSlug(name: string): string {
  const slug = name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!slug) return FALLBACK;
  // Reserved for the list page's share image route (see projectSlugSchema).
  return /^opengraph-image(?:-|$)/.test(slug) ? `${FALLBACK}-${slug}` : slug;
}

function truncate(slug: string, max: number): string {
  return slug.slice(0, max).replace(/-+$/g, "") || FALLBACK;
}

/**
 * A slug generated from the project name (PRJ-008), unique among `taken` (live, draft and old slugs): the first
 * collision gets `-2`, then `-3`, and the result never exceeds 80 characters.
 */
export function slugFromName(name: string, taken: ReadonlySet<string>): string {
  const base = truncate(baseSlug(name), PROJECT_LIMITS.slug);
  if (!taken.has(base)) return base;
  for (let n = 2; ; n += 1) {
    const suffix = `-${n}`;
    const candidate = `${truncate(base, PROJECT_LIMITS.slug - suffix.length)}${suffix}`;
    if (!taken.has(candidate)) return candidate;
  }
}
