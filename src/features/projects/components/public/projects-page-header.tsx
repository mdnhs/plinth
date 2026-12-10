import type { ReactNode } from "react";
import { RevealWords } from "@/shared/ui/reveal-words";
import { PageRow } from "@/shared/ui/page-row";

/**
 * `/projects` page header (PRJ-064): Figma `Row / Projects header` 1440 `2019:2923`, 768 `73:1463`, 390 `68:1083`.
 * Padding 40/32/28 (40/20/28 at 390), gap 14: H1 (Heading/H2 at 390), the intro (Body/Large
 * `foreground-secondary`, OD-104) and the filter chips (`children`, only with two or more categories, OD-139).
 * Full-width bottom rule.
 */
export function ProjectsPageHeader({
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
      slot="projects-page-header"
      bordered
      className="flex flex-col items-start gap-space-3-5 px-space-5 pt-space-10 pb-space-7 md:px-space-8"
    >
      <h1
        data-slot="projects-page-title"
        className="text-heading-h2 w-full break-words text-foreground md:text-heading-h1"
      >
        <RevealWords delay={0.1}>{title}</RevealWords>
      </h1>
      {intro ? (
        <p
          data-slot="projects-page-intro"
          className="text-body-large w-full text-foreground-secondary"
        >
          {intro}
        </p>
      ) : null}
      {children}
    </PageRow>
  );
}
