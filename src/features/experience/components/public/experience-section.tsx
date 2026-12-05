import { SectionHeader } from "@/shared/ui/section-header";
import { ExperienceTimeline, type TimelineEntry } from "./experience-timeline";
import { HatchRow, PageRow } from "./page-row";

export type ExperienceSectionProps = {
  roles: TimelineEntry[];
  /** Section title: the layout's title override or the section label (OD-104). */
  title: string;
  /** The layout's intro override; no subtitle when empty (OD-104). */
  intro?: string;
};

/**
 * The home page Experience section (EXP-060, EXP-061): Figma 1440 `Row / Divider 1` + `Row / Experience header`
 * (`2019:1881`) + `Row / Experience content` (`2019:1884`); 1920 `54:3711`/`54:3713`, 768 `65:3527`/`65:3530`, 390
 * `65:1631`/`65:1634`. Header: the Section Header with "View all experience ↗" ("View all" below 768) to
 * `/experience`, a full-width bottom rule. Content: the timeline, padding 0/32/48 (0/20/48 at 390).
 */
export function ExperienceSection({ roles, title, intro }: ExperienceSectionProps) {
  return (
    <section id="experience" aria-labelledby="experience-title" className="scroll-mt-14">
      <HatchRow slot="experience-divider" />
      <PageRow slot="experience-header" bordered>
        <SectionHeader
          title={title}
          titleId="experience-title"
          subtitle={intro || undefined}
          action={{ label: "View all experience", mobileLabel: "View all", href: "/experience" }}
        />
      </PageRow>
      <PageRow slot="experience-content" className="px-space-5 pb-space-12 md:px-space-8">
        <ExperienceTimeline roles={roles} />
      </PageRow>
    </section>
  );
}
