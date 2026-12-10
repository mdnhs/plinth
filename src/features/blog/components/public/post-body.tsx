import type { ReactNode } from "react";
import type { RichTextDoc } from "@/shared/lib/rich-text/types";
import { PageRow } from "@/shared/ui/page-row";
import { RichTextContent } from "@/shared/ui/rich-text-content";

/**
 * `Row / Post body` (BLG-068, BLG-073): Figma 1920 `63:851`, 1440 `2019:3175`, 768 `73:1146`, 390 `65:4712`. Padding
 * 40/32/48 (40/20/48 at 390), gap 18: the article (`RichTextContent` `post` variant: the article look with the frame's 16px block gap and
 * `foreground-secondary` paragraphs, server-rendered, no client
 * code; inline images under the media base with their sizes; code blocks scroll inside the column) and the share row
 * (`children`).
 */
export function PostBody({
  body,
  mediaBaseUrl,
  children,
}: {
  body: RichTextDoc;
  mediaBaseUrl: string | null;
  children?: ReactNode;
}) {
  return (
    <PageRow
      slot="post-body"
      className="flex flex-col items-start gap-[18px] px-space-5 pt-space-10 pb-space-12 md:px-space-8"
    >
      <div data-slot="post-article" className="w-full min-w-0">
        <RichTextContent doc={body} variant="post" mediaBaseUrl={mediaBaseUrl} />
      </div>
      {children}
    </PageRow>
  );
}
