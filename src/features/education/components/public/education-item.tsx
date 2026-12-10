import { OrgLogo } from "@/shared/ui/org-logo";
import type { EducationPayload } from "../../server/public-view";

export type EducationItemProps = {
  /** One visible entry as `GET /api/education` gives it (EDU-021, EDU-022). */
  entry: EducationPayload;
  /** The heading level of the title: 3 under the home section's h2 (the About page passes its own). */
  headingLevel?: 2 | 3 | 4;
};

/**
 * One Education item (EDU-061, EDU-062): Figma 1440 `Item / Westbrook Institute of Technology` (`2019:2531`), 1920
 * `48:260`, 768 `65:4117`, 390 `65:2221`. The padded institution logo frame (56 with a 40 logo, 48 with 35 at 390;
 * decorative) and the card (1px `border`, radius lg, `card`, padding 18/20): the heading block (title Heading/H3,
 * `Institution  ·  Location` Body/Small, the program line Caption; gap 6) and the mono years pill, right of the text
 * from 768 and under it at 390. A Course or Certificate (EDU-063, OD-162, undrawn) is the same item with a 40 logo
 * frame and the title in Label/Strong.
 */
export function EducationItem({ entry, headingLevel = 3 }: EducationItemProps) {
  const small = entry.type !== "degree";
  const Heading = `h${headingLevel}` as const;
  const location = entry.location.trim();
  return (
    <article
      data-slot="education-item"
      data-type={entry.type}
      className="flex w-full items-start gap-space-4"
    >
      <OrgLogo
        name={entry.institution}
        logoUrl={entry.logo?.url ?? null}
        size={small ? "institution-small" : "institution"}
        slot="education-logo"
      />
      <div
        data-slot="education-card"
        className="flex min-w-0 flex-1 flex-col items-start rounded-lg border border-border bg-card px-space-5 py-[18px] transition-[border-color,box-shadow] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:border-border-strong hover:shadow-xs md:flex-row md:items-center md:justify-between"
      >
        <div data-slot="education-heading" className="flex min-w-0 flex-col gap-space-1-5">
          <Heading
            data-slot="education-title"
            className={`break-words text-foreground ${small ? "text-label-strong" : "text-heading-h3"}`}
          >
            {entry.degree}
          </Heading>
          <p
            data-slot="education-institution"
            className="break-words whitespace-pre-wrap text-body-small text-foreground-secondary"
          >
            {entry.institution}
            {location ? `  ·  ${location}` : null}
          </p>
          <p
            data-slot="education-program"
            className="text-caption leading-4 text-foreground-secondary"
          >
            {entry.programLine}
          </p>
        </div>
        <p
          data-slot="education-years"
          className="shrink-0 rounded-full border border-border bg-secondary px-space-2-5 py-space-1 text-mono-small leading-4 whitespace-nowrap text-foreground"
        >
          {entry.years}
        </p>
      </div>
    </article>
  );
}
