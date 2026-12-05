import { richTextToHtml } from "@/shared/lib/rich-text/render-html";
import type { RichTextDoc } from "@/shared/lib/rich-text/types";
import { richTextClassName, type RichTextVariant } from "./rich-text-classes";

type RichTextContentProps = {
  doc: RichTextDoc;
  variant: RichTextVariant;
  /** Public base URL of the media bucket (site settings); images are left out without it. */
  mediaBaseUrl?: string | null;
};

/**
 * RTE-020: stored rich text as HTML, rendered on the server with the RTE-001 extension set after
 * `normalizeRichText` (so hostile JSON cannot inject markup). Ships no client JavaScript; an empty
 * document renders nothing. Typography per variant: RTE-021.
 */
export function RichTextContent({ doc, variant, mediaBaseUrl }: RichTextContentProps) {
  const html = richTextToHtml(doc, { mediaBaseUrl });
  if (!html) return null;
  return (
    <div
      data-slot="rich-text"
      data-variant={variant}
      className={richTextClassName(variant)}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
