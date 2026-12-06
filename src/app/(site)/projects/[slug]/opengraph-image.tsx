import { cacheLife, cacheTag } from "next/cache";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getProjectDetail, getProjectDetailSlugs } from "@/features/projects";
import { defaultOgImage, ogImageContentType, ogImageSize } from "@/features/seo";
import { getSiteSettings } from "@/features/site-settings";
import { cacheTags } from "@/server/cache";
import { fetchShareImage } from "@/server/share-image";
import type { ThemeAccent } from "@/shared/lib/theme";

export const size = ogImageSize;
export const contentType = ogImageContentType;

export async function generateStaticParams() {
  const slugs = await getProjectDetailSlugs();
  return slugs.length > 0 ? slugs.map((slug) => ({ slug })) : [{ slug: "__none__" }];
}

/**
 * The uploaded share image's bytes (timeout, size cap, image types only), cached with the projects and the storage
 * settings (its URL is built from the public media base); null when it cannot be read, cached for minutes only.
 */
async function uploadedImage(url: string): Promise<{ type: string; body: Uint8Array } | null> {
  "use cache";
  cacheTag(cacheTags.projects, cacheTags.siteSettings);
  const image = await fetchShareImage(url);
  // A timeout or a storage error is often transient: keep that fallback for minutes, not days.
  if (image) cacheLife("days");
  else cacheLife("minutes");
  return image;
}

/**
 * Share image of a detail page (PRJ-075): the uploaded 1200x630 image when there is one, else a generated card with
 * the project name, its category and year, and the site accent. A slug without a public detail page (unknown, draft,
 * case study off) answers 404 like the page itself (PRJ-069): this route is outside the proxy matcher.
 */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  // Per request, like the detail page: a route answer cached for a slug (a 404 for a hidden one, or the old card)
  // did not follow the tag or path revalidation of a later publish (e2e). The reads below stay tag-cached.
  await connection();
  const { slug } = await params;
  const [view, settings] = await Promise.all([getProjectDetail(slug), getSiteSettings()]);
  if (view.kind !== "project") notFound();
  const { project } = view;
  if (project.ogImageUrl) {
    const uploaded = await uploadedImage(project.ogImageUrl);
    if (uploaded)
      return new Response(uploaded.body as BodyInit, {
        headers: { "content-type": uploaded.type },
      });
  }
  return defaultOgImage({
    getSettings: async () => ({
      title: project.name,
      description: [project.category, String(project.year)].filter(Boolean).join(" · "),
      accent: settings.accent as ThemeAccent,
    }),
  });
}
