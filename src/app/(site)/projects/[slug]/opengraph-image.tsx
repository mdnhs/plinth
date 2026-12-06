import { getProjectDetail, getProjectDetailSlugs } from "@/features/projects";
import { defaultOgImage, ogImageContentType, ogImageSize } from "@/features/seo";
import { getSiteSettings } from "@/features/site-settings";
import type { ThemeAccent } from "@/shared/lib/theme";

export const size = ogImageSize;
export const contentType = ogImageContentType;

export async function generateStaticParams() {
  const slugs = await getProjectDetailSlugs();
  return slugs.length > 0 ? slugs.map((slug) => ({ slug })) : [{ slug: "__none__" }];
}

/**
 * Generated share image of a detail page (PRJ-075): the project name, its category and year, and the site accent.
 * An uploaded share image is the page's `og:image` itself (generateMetadata); serving its bytes here is Task 7.
 */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [view, settings] = await Promise.all([getProjectDetail(slug), getSiteSettings()]);
  const project = view.kind === "project" ? view.project : null;
  return defaultOgImage({
    getSettings: async () => ({
      title: project ? project.name : settings.title,
      description: project
        ? [project.category, String(project.year)].filter(Boolean).join(" · ")
        : "",
      accent: settings.accent as ThemeAccent,
    }),
  });
}
