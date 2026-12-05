import { cacheLife, cacheTag } from "next/cache";
import { formatPeriod, getExperienceDetail, getExperienceDetailSlugs } from "@/features/experience";
import { defaultOgImage, ogImageContentType, ogImageSize } from "@/features/seo";
import { getSiteSettings } from "@/features/site-settings";
import { cacheTags } from "@/server/cache";
import type { ThemeAccent } from "@/shared/lib/theme";

export const size = ogImageSize;
export const contentType = ogImageContentType;

export async function generateStaticParams() {
  const slugs = await getExperienceDetailSlugs();
  return slugs.length > 0 ? slugs.map((slug) => ({ slug })) : [{ slug: "__none__" }];
}

/** The uploaded share image's bytes, cached with the role (tag `experience`); null when it cannot be read. */
async function uploadedImage(url: string): Promise<{ type: string; body: Uint8Array } | null> {
  "use cache";
  cacheTag(cacheTags.experience);
  cacheLife("days");
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return {
      type: res.headers.get("content-type") ?? "image/webp",
      body: new Uint8Array(await res.arrayBuffer()),
    };
  } catch {
    return null;
  }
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
