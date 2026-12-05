import { ExperienceTimelineSkeleton, PageRow } from "@/features/experience";

/** `/experience` loading state (EXP-070, Figma `56:358`): skeleton rows with the timeline line drawn, no spinner. */
export default function ExperienceLoading() {
  return (
    <main aria-busy="true" aria-label="Loading experience">
      <PageRow slot="experience-loading" className="px-space-5 pb-space-12 md:px-space-8">
        <ExperienceTimelineSkeleton />
      </PageRow>
    </main>
  );
}
