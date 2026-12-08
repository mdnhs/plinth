import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  getProjectsListView,
  ProjectFilter,
  ProjectFilterView,
  ProjectListGrid,
  ProjectsPageHeader,
  toProjectCardData,
} from "@/features/projects";
import { contactHref } from "@/features/messages";
import { getPublishedProfile, HomeTopBar, toNavbarProfile } from "@/features/profile";
import { getHomepageLayout, SECTION_META } from "@/features/sections";
import { buildMetadata } from "@/features/seo";
import { HatchRow, PageRow } from "@/shared/ui/page-row";

async function projectsCopy() {
  const layout = await getHomepageLayout();
  const config = layout.sections.find((s) => s.type === "projects");
  // OD-104: the section label as title, the layout's projects intro on both the section and this page.
  return { title: config?.title ?? SECTION_META.projects.label, intro: config?.intro };
}

export async function generateMetadata() {
  const { title, intro } = await projectsCopy();
  return buildMetadata({ path: "/projects", title, description: intro });
}

/**
 * `/projects` (PRJ-064, PRJ-065, PRJ-069, PRJ-070): Figma 1440 `2019:2908`, 1920 `68:468`, 768 `73:1448`, 390
 * `68:1068`. The navbar row (OD-109), the page header with the category chips, the grid of the shown projects with
 * the "Showing N projects" footnote, and the hatch divider above the (later) footer. Static: tagged cached reads
 * only; the chips filter the prerendered list in the browser (`?category=`). 404 without a shown published project
 * (OD-146).
 */
export default async function ProjectsPage() {
  const [view, copy, profile] = await Promise.all([
    getProjectsListView(),
    projectsCopy(),
    getPublishedProfile(),
  ]);
  if (view.projects.length === 0) notFound();
  const cards = view.projects.map(toProjectCardData);
  const { categories } = view;
  return (
    <>
      {profile ? (
        <HomeTopBar
          profile={toNavbarProfile(profile)}
          // MSG-043: Contact Me follows the contact link (the Contact page, or the home section).
          contactHref={(await contactHref()) ?? undefined}
          resumeHref={profile.resumeUrl}
          hideMissingResume
          tabletPadding={24}
        />
      ) : null}
      <main>
        <ProjectsPageHeader title={copy.title} intro={copy.intro}>
          {categories.length > 0 ? (
            // nuqs reads the URL in the browser: the prerendered fallback shows "All" until the island hydrates.
            <Suspense fallback={<ProjectFilterView categories={categories} active={null} />}>
              <ProjectFilter categories={categories} />
            </Suspense>
          ) : null}
        </ProjectsPageHeader>
        <PageRow slot="projects-list" className="px-space-5 pt-space-8 pb-space-12 md:px-space-8">
          <Suspense
            fallback={<ProjectListGrid projects={cards} categories={categories} unfiltered />}
          >
            <ProjectListGrid projects={cards} categories={categories} />
          </Suspense>
        </PageRow>
        <HatchRow slot="projects-list-divider" />
      </main>
    </>
  );
}
