import { HatchRow, PageRow } from "@/shared/ui/page-row";
import { SectionHeader } from "@/shared/ui/section-header";
import type { EducationPayload } from "../../server/public-view";
import { EducationItem } from "./education-item";

export type EducationSectionProps = {
  /** The visible entries in order (EDU-008), as the public payload. */
  entries: EducationPayload[];
  /** Section title: the layout's title override or the section label (OD-104). */
  title: string;
  /** The layout's intro override; no subtitle when empty (OD-104). */
  intro?: string;
};

/**
 * The home page Education section (EDU-060, EDU-061): Figma 1440 `Row / Divider 5` + `Row / Education header` +
 * `Row / Education content` (`2019:2523`/`2019:2524`/`2019:2527`); 1920 `55:355`/`54:3739`/`54:3741`, 768
 * `65:4109`/`65:4110`/`65:4113`, 390 `65:2213`/`65:2214`/`65:2217`. Header: the Section Header without a link (none
 * drawn, OD-166) and the full-width bottom rule. Content: padding 0/32/48 (0/20/48 at 390), 32 above the list. A
 * server component with no client island (EDU-064).
 */
export function EducationSection({ entries, title, intro }: EducationSectionProps) {
  return (
    <section id="education" aria-labelledby="education-title" className="scroll-mt-14">
      <HatchRow slot="education-divider" />
      <PageRow slot="education-header" bordered>
        <SectionHeader title={title} titleId="education-title" subtitle={intro || undefined} />
      </PageRow>
      <PageRow slot="education-content" className="px-space-5 pb-space-12 md:px-space-8">
        {/* OD-173: entries stack 16 apart (one entry is drawn). */}
        <ul data-slot="education-list" className="flex flex-col gap-space-4 pt-space-8">
          {entries.map((entry, index) => (
            <li key={`${index}-${entry.degree}`}>
              <EducationItem entry={entry} />
            </li>
          ))}
        </ul>
      </PageRow>
    </section>
  );
}
