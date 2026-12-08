/**
 * The generated share card text of a post (BLG-075, the OG card look `2095:17397` through the SEO feature's
 * `defaultOgImage`): the post title and "<site host>/blog" (the accent comes from the settings). Used when the post has
 * no uploaded share image.
 */
export function blogShareCard(
  title: string,
  siteUrl: string,
): { title: string; description: string } {
  let host = siteUrl;
  try {
    host = new URL(siteUrl).host;
  } catch {
    // Not a URL (never in production: NEXT_PUBLIC_SITE_URL is validated); keep the value as written.
  }
  return { title, description: `${host}/blog` };
}
