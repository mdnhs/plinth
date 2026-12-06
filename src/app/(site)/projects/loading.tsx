import { ProjectsGridSkeleton } from "@/features/projects";
import { PageRow } from "@/shared/ui/page-row";

/** `/projects` loading state (PRJ-071, Figma `2062:13855`): four skeleton cards in the grid, no spinner. */
export default function ProjectsLoading() {
  return (
    <main aria-busy="true" aria-label="Loading projects">
      <PageRow slot="projects-loading" className="px-space-5 pt-space-8 pb-space-12 md:px-space-8">
        <ProjectsGridSkeleton />
      </PageRow>
    </main>
  );
}
