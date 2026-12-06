import { HatchRow, PageRow } from "@/shared/ui/page-row";
import { SectionHeader } from "@/shared/ui/section-header";
import type { ProjectCardData } from "../../lib/card";
import { ProjectGrid } from "./project-grid";

export type ProjectsSectionProps = {
  projects: ProjectCardData[];
  /** Section title: the layout's title override or the section label (OD-104). */
  title: string;
  /** The layout's intro override; no subtitle when empty (OD-104). */
  intro?: string;
};

/**
 * The home page Projects section (PRJ-060, PRJ-061): Figma 1440 `Row / Divider 2` + `Row / Projects header`
 * (`2019:1967`) + `Row / Projects content` (`2019:1970`); 1920 `54:3718`/`54:3720`, 768 `65:3607`/`65:3610`, 390
 * `65:1711`/`65:1714`. Header: the Section Header with "View all projects ↗" ("View all" below 768) to `/projects`
 * and a full-width bottom rule. Content: padding 32 above the grid, 0/32/48 (0/20/48 at 390), the 2-column grid of
 * up to four cards (PRJ-014) with the hover/dim island.
 */
export function ProjectsSection({ projects, title, intro }: ProjectsSectionProps) {
  return (
    <section id="projects" aria-labelledby="projects-title" className="scroll-mt-14">
      <HatchRow slot="projects-divider" />
      <PageRow slot="projects-header" bordered>
        <SectionHeader
          title={title}
          titleId="projects-title"
          subtitle={intro || undefined}
          action={{ label: "View all projects", mobileLabel: "View all", href: "/projects" }}
        />
      </PageRow>
      <PageRow slot="projects-content" className="px-space-5 pt-space-8 pb-space-12 md:px-space-8">
        <ProjectGrid projects={projects} label={title} />
      </PageRow>
    </section>
  );
}
