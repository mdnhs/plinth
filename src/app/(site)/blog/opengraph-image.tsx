import { getBlogListPage } from "@/features/blog";
import { getHomepageLayout, listIntroOf, SECTION_META } from "@/features/sections";
import { defaultOgImage, ogImageContentType, ogImageSize } from "@/features/seo";
import { getSiteSettings } from "@/features/site-settings";
import type { ThemeAccent } from "@/shared/lib/theme";

export const size = ogImageSize;
export const contentType = ogImageContentType;

/** `/blog` share image (BLG-075): the page title, the list intro (or the post count) and the accent. */
export default async function Image() {
  const [settings, layout, view] = await Promise.all([
    getSiteSettings(),
    getHomepageLayout(),
    getBlogListPage(),
  ]);
  const entry = layout.sections.find((s) => s.type === "blog");
  const count = view.rows.length;
  return defaultOgImage({
    getSettings: async () => ({
      title: entry?.title ?? SECTION_META.blog.label,
      description: (entry && listIntroOf(entry)) ?? `${count} ${count === 1 ? "post" : "posts"}`,
      accent: settings.accent as ThemeAccent,
    }),
  });
}
