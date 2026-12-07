import type { ReactNode } from "react";
import type { RichTextDoc } from "@/shared/lib/rich-text/types";
import { PageRow } from "@/shared/ui/page-row";
import { RichTextContent } from "@/shared/ui/rich-text-content";
import type { RichTextVariant } from "@/shared/ui/rich-text-content";

/**
 * The page body of About, Privacy and Terms (PGS-082, PGS-090, PGS-092): Figma `Row / Page body` (`2022:1768`,
 * `2022:2083`, `2022:2165`; 1440 `2022:3080`, 768 `2022:4386`, 390 `2022:5644`): the 896 column, padding 40 top / 48
 * bottom / 32 sides (20 at 390), a column with gap 18: the "Rich text (from CMS)" block (`RichTextContent`, the `page`
 * variant: blocks 16 apart, Body/Default `foreground-secondary`, h2 Heading/H3) and, on About, the actions (passed in).
 * Without a body the rich text is left out (an About with only an intro keeps its actions here).
 */
export function PageBody({
  doc,
  variant = "page",
  mediaBaseUrl,
  children,
}: {
  doc: RichTextDoc | null;
  variant?: RichTextVariant;
  mediaBaseUrl?: string | null;
  children?: ReactNode;
}) {
  return (
    <PageRow
      slot="page-body"
      className="flex flex-col items-start gap-[18px] px-space-5 pt-space-10 pb-space-12 md:px-space-8"
    >
      {doc ? (
        <div data-slot="page-rich-text" className="w-full min-w-0">
          <RichTextContent doc={doc} variant={variant} mediaBaseUrl={mediaBaseUrl} />
        </div>
      ) : null}
      {children}
    </PageRow>
  );
}
