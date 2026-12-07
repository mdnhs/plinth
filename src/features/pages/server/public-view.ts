import { mediaUrl } from "@/shared/lib/rich-text/media";
import type { RichTextDoc } from "@/shared/lib/rich-text/types";
import type { PagePayload, PublicPage } from "../schemas/pages";

/** Rewrites each rich text image `src` (an upload key) to its public URL; an image without one is left out. */
function resolveBodyImages(doc: RichTextDoc, base: string | null): RichTextDoc {
  const walk = (node: unknown): unknown => {
    if (!node || typeof node !== "object") return node;
    const record = node as { type?: unknown; attrs?: Record<string, unknown>; content?: unknown };
    if (record.type === "image") {
      const src = typeof record.attrs?.src === "string" ? mediaUrl(base, record.attrs.src) : null;
      return src ? { ...record, attrs: { ...record.attrs, src } } : null;
    }
    if (!Array.isArray(record.content)) return record;
    return { ...record, content: record.content.map(walk).filter((child) => child !== null) };
  };
  return walk(doc) as RichTextDoc;
}

/**
 * The public payload of one page (PGS-021): an allow-list, so a field added to `PublicPage` later never reaches the
 * API by accident. No id, version, row timestamps, media base URL or upload key: image sources are public URLs.
 */
export function toPagePayload(page: PublicPage): PagePayload {
  return {
    key: page.key,
    title: page.title,
    intro: page.intro,
    body: page.body ? resolveBodyImages(page.body, page.mediaBaseUrl) : null,
    contentUpdatedAt: page.contentUpdatedAt,
    options: page.options
      ? {
          showExperience: page.options.showExperience,
          showEducation: page.options.showEducation,
          showStack: page.options.showStack,
        }
      : null,
    seo: {
      metaTitle: page.seo.metaTitle,
      metaDescription: page.seo.metaDescription,
      indexed: page.seo.indexed,
    },
  };
}
