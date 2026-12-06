import { getProjectsListView } from "@/features/projects";
import { getHomepageLayout, SECTION_META } from "@/features/sections";
import { defaultOgImage, ogImageContentType, ogImageSize } from "@/features/seo";
import { getSiteSettings } from "@/features/site-settings";
import type { ThemeAccent } from "@/shared/lib/theme";

export const size = ogImageSize;
export const contentType = ogImageContentType;

/** `/projects` share image (PRJ-075): the section title, the intro (or the project count) and the accent. */
export default async function Image() {
  const [settings, layout, view] = await Promise.all([
    getSiteSettings(),
    getHomepageLayout(),
    getProjectsListView(),
  ]);
  const config = layout.sections.find((s) => s.type === "projects");
  const count = view.projects.length;
  return defaultOgImage({
    getSettings: async () => ({
      title: config?.title ?? SECTION_META.projects.label,
      description: config?.intro ?? `${count} ${count === 1 ? "project" : "projects"}`,
      accent: settings.accent as ThemeAccent,
    }),
  });
}
