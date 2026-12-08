/** The profile fields the About JSON-LD reads (the public profile payload has them all). */
export type AboutPerson = {
  fullName: string;
  headline: string;
  avatarUrl: string | null;
  avatarVariants: { width: number; url: string }[];
  socialLinks: { url: string; enabled?: boolean }[];
};

const isWebUrl = (url: string) => /^https?:\/\//i.test(url);

/**
 * The About page's structured data (PGS-103, OD-220): one `ProfilePage` whose `mainEntity` is the owner `Person`:
 * `name` the full name, `jobTitle` the headline (left out when empty), `url` the site URL, `image` the avatar's 512
 * variant (else the avatar) when set, `sameAs` the enabled social links that are web URLs (no email). The caller renders
 * it only while the Structured data switch is on (OD-81) and the About page is public (PGS-008).
 */
export function aboutJsonLd(profile: AboutPerson, siteUrl: string): Record<string, unknown> {
  const url = siteUrl.replace(/\/+$/, "") + "/";
  const image =
    profile.avatarVariants.find((variant) => variant.width === 512)?.url ?? profile.avatarUrl;
  const sameAs = profile.socialLinks
    .filter((link) => link.enabled !== false && isWebUrl(link.url))
    .map((link) => link.url);
  return {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    url: `${url}about`,
    mainEntity: {
      "@type": "Person",
      name: profile.fullName,
      ...(profile.headline.trim() ? { jobTitle: profile.headline.trim() } : {}),
      url,
      ...(image ? { image } : {}),
      ...(sameAs.length > 0 ? { sameAs } : {}),
    },
  };
}
