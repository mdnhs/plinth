import { cacheLife, cacheTag } from "next/cache";
import { formatPeriod, getExperienceDetail, getExperienceDetailSlugs } from "@/features/experience";
import { defaultOgImage, ogImageContentType, ogImageSize } from "@/features/seo";
import { getSiteSettings } from "@/features/site-settings";
import { cacheTags } from "@/server/cache";
import { fetchShareImage } from "@/server/share-image";
import type { ThemeAccent } from "@/shared/lib/theme";

export const size = ogImageSize;
export const contentType = ogImageContentType;

export async function generateStaticParams() {
  const slugs = await getExperienceDetailSlugs();
  return slugs.length > 0 ? slugs.map((slug) => ({ slug })) : [{ slug: "__none__" }];
}

/**
 * The uploaded share image's bytes (timeout, size cap, image types only), cached with the role and the storage
 * settings (its URL is built from the public media base); null when it cannot be read.
 */
async function uploadedImage(url: string): Promise<{ type: string; body: Uint8Array } | null> {
  "use cache";
  cacheTag(cacheTags.experience, cacheTags.siteSettings);
  cacheLife("days");
  return fetchShareImage(url);
}

/**
 * Share image of a detail page (EXP-075): the uploaded 1200x630 image when there is one, else a generated card with
 * the role, company, period and the site accent.
 */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [view, settings] = await Promise.all([getExperienceDetail(slug), getSiteSettings()]);
  const role = view.kind === "role" ? view.role : null;
  if (role?.ogImageUrl) {
    const uploaded = await uploadedImage(role.ogImageUrl);
    if (uploaded)
      return new Response(uploaded.body as BodyInit, {
        headers: { "content-type": uploaded.type },
      });
  }
  return defaultOgImage({
    getSettings: async () => ({
      title: role ? `${role.role} at ${role.company}` : settings.title,
      description: role
        ? `${role.company} · ${formatPeriod(role.startMonth, role.endMonth, role.isCurrent)}`
        : "",
      accent: settings.accent as ThemeAccent,
    }),
  });
}
