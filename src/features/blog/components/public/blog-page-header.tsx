import type { ReactNode } from "react";
import { RevealWords } from "@/shared/ui/reveal-words";
import { PageRow } from "@/shared/ui/page-row";

/**
 * `/blog` page header (BLG-064): Figma `Row / Blog header` 1920 `63:947`, 1440 `2019:3092`, 768 `73:1252`, 390
 * `65:4818`. Padding 40/32/28 (40/20/28 at 390), gap 14: H1 (Heading/H2 at 390), the lead (Body/Large
 * `foreground-secondary`, the layout's `listIntro`, else its intro, OD-206) and the tag chips (`children`, only with two
 * or more tags). Full-width bottom rule.
 */
export function BlogPageHeader({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: string;
  children?: ReactNode;
}) {
  return (
    <PageRow
      slot="blog-page-header"
      bordered
      className="flex flex-col items-start gap-space-3-5 px-space-5 pt-space-10 pb-space-7 md:px-space-8"
    >
      <h1
        id="blog-page-title"
        data-slot="blog-page-title"
        className="text-heading-h2 w-full scroll-mt-14 break-words text-foreground md:text-heading-h1"
      >
        <RevealWords delay={0.1}>{title}</RevealWords>
      </h1>
      {intro ? (
        <p data-slot="blog-page-intro" className="text-body-large w-full text-foreground-secondary">
          {intro}
        </p>
      ) : null}
      {children}
    </PageRow>
  );
}
