import type { Metadata } from "next";
import { buildRootMetadata } from "@/features/seo";

/** Fixed interface title of the 404 page (UI copy, like "Back home"). */
export const NOT_FOUND_TITLE = "Page not found";

/**
 * Metadata of the 404 (PGS-070): the site defaults (`buildRootMetadata`, cached settings only), the title "Page not
 * found" through the site's title template ("Page not found · <site title>" with that template). `noindex` is the
 * one Next injects into every 404 response (a second robots tag here would duplicate it).
 */
export async function buildNotFoundMetadata(
  root: () => Promise<Metadata> = () => buildRootMetadata(),
): Promise<Metadata> {
  const base = await root();
  const title = base.title;
  const template =
    title && typeof title === "object" && "template" in title && title.template
      ? title.template
      : "%s";
  return {
    ...base,
    title: { absolute: template.replace("%s", NOT_FOUND_TITLE) },
  };
}
