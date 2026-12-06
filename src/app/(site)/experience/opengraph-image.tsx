import { getExperienceTimeline } from "@/features/experience";
import { getHomepageLayout, SECTION_META } from "@/features/sections";
import { defaultOgImage, ogImageContentType, ogImageSize } from "@/features/seo";
import { getSiteSettings } from "@/features/site-settings";
import type { ThemeAccent } from "@/shared/lib/theme";

export const size = ogImageSize;
export const contentType = ogImageContentType;

/** `/experience` share image (EXP-075): "Experience", the section intro (or the role count) and the accent. */
export default async function Image() {
  const [settings, layout, timeline] = await Promise.all([
    getSiteSettings(),
    getHomepageLayout(),
    getExperienceTimeline(),
  ]);
  const config = layout.sections.find((s) => s.type === "experience");
  const { roles, companies } = timeline.stats;
  return defaultOgImage({
    getSettings: async () => ({
      title: config?.title ?? SECTION_META.experience.label,
      description:
        config?.intro ??
        `${roles} ${roles === 1 ? "role" : "roles"} · ${companies} ${companies === 1 ? "company" : "companies"}`,
      accent: settings.accent as ThemeAccent,
    }),
  });
}
