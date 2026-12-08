import { notFound } from "next/navigation";
import {
  ExperiencePageHeader,
  ExperienceTimeline,
  getExperienceTimeline,
  HatchRow,
  PageRow,
} from "@/features/experience";
import { contactHref } from "@/features/messages";
import { getPublishedProfile, HomeTopBar, toNavbarProfile } from "@/features/profile";
import { getHomepageLayout, SECTION_META } from "@/features/sections";
import { buildMetadata } from "@/features/seo";

async function experienceCopy() {
  const layout = await getHomepageLayout();
  const config = layout.sections.find((s) => s.type === "experience");
  // OD-104: the section label as title, the layout's experience intro on both the section and this page.
  return { title: config?.title ?? SECTION_META.experience.label, intro: config?.intro };
}

export async function generateMetadata() {
  const { title, intro } = await experienceCopy();
  // EXP-075: title "Experience" and the section intro as description.
  return buildMetadata({ path: "/experience", title, description: intro });
}

/**
 * `/experience` (EXP-063, EXP-068, EXP-069): Figma 1440 `2019:2664`, 1920 `69:587`, 768 `73:1627`, 390 `69:1324`.
 * The navbar row (brand and Resume when a PDF exists, OD-109), the page header with stats, the timeline of the
 * shown roles and the hatch divider above the (later) footer. Static: tagged cached reads only. 404 without a shown
 * published role (OD-110).
 */
export default async function ExperiencePage() {
  const [timeline, copy, profile] = await Promise.all([
    getExperienceTimeline(),
    experienceCopy(),
    getPublishedProfile(),
  ]);
  if (timeline.roles.length === 0) notFound();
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
        <ExperiencePageHeader title={copy.title} intro={copy.intro} stats={timeline.stats} />
        <PageRow slot="experience-list" className="px-space-5 pb-space-12 md:px-space-8">
          <ExperienceTimeline roles={timeline.roles} headingLevel={2} />
        </PageRow>
        <HatchRow slot="experience-list-divider" />
      </main>
    </>
  );
}
