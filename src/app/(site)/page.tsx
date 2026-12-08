import type { ReactNode } from "react";
import { EducationSection, getEducationHome, type EducationHomeView } from "@/features/education";
import { ExperienceSection, getExperienceTimeline } from "@/features/experience";
import {
  getHeroProofStats,
  getPublishedProfile,
  HeroEmptyState,
  HeroSection,
  toNavbarProfile,
} from "@/features/profile";
import { HomeNavbar } from "@/features/profile/client";
import { contactHref, getLetsTalkHome, LetsTalkSection } from "@/features/messages";
import { getHomeProjects, ProjectsSection, toProjectCardData } from "@/features/projects";
import {
  getHomepageLayout,
  navbarSectionsOf,
  navLabelOf,
  SECTION_META,
  type SectionConfig,
  type SectionType,
} from "@/features/sections";
import { buildMetadata, JsonLd } from "@/features/seo";
import { getTechStackHome, TechStackSection } from "@/features/tech-stack";
import { getSiteSettings } from "@/features/site-settings";
import type { ThemeAccent } from "@/shared/lib/theme";

export async function generateMetadata() {
  const [settings, profile] = await Promise.all([getSiteSettings(), getPublishedProfile()]);
  return buildMetadata({
    path: "/",
    // PRO-044: the site description, else the published hero bio; nothing when neither exists.
    description: settings.description || profile?.bio || undefined,
  });
}

type RenderedSection = { type: SectionType; id: string; label: string; node: ReactNode };

/**
 * The page sections after the hero, in the homepage layout order (SEC-040, SEC-041): a section renders only when the
 * layout shows it and its slice has content; slices without a public section yet render nothing.
 */
async function layoutSections(
  sections: SectionConfig[],
  education: EducationHomeView,
): Promise<RenderedSection[]> {
  const [timeline, projects, stack, letsTalk] = await Promise.all([
    getExperienceTimeline(),
    getHomeProjects(),
    getTechStackHome(),
    getLetsTalkHome(),
  ]);
  const rendered: RenderedSection[] = [];
  for (const section of sections) {
    if (!section.visible) continue;
    if (section.type === "experience" && timeline.roles.length > 0) {
      // EXP-060: title = the layout's title override or the section label; intro from the layout (OD-104).
      const title = section.title ?? SECTION_META.experience.label;
      rendered.push({
        type: "experience",
        id: "experience",
        label: navLabelOf(SECTION_META.experience),
        node: (
          <ExperienceSection
            key="experience"
            roles={timeline.roles}
            title={title}
            intro={section.intro}
          />
        ),
      });
    }
    if (section.type === "projects" && projects.length > 0) {
      // PRJ-060: at most four shown projects (PRJ-014); title and intro from the layout (OD-104).
      const title = section.title ?? SECTION_META.projects.label;
      rendered.push({
        type: "projects",
        id: "projects",
        label: navLabelOf(SECTION_META.projects),
        node: (
          <ProjectsSection
            key="projects"
            projects={projects.map(toProjectCardData)}
            title={title}
            intro={section.intro}
          />
        ),
      });
    }
    if (section.type === "stack" && stack.groups.length > 0) {
      // TEC-060, TEC-066: only visible technologies in non-empty groups (TEC-008); the navbar says "Stack" (navLabel,
      // OD-184); title and intro from the layout (OD-104). No JSON-LD (TEC-075, OD-184).
      const title = section.title ?? SECTION_META.stack.label;
      rendered.push({
        type: "stack",
        id: "stack",
        label: navLabelOf(SECTION_META.stack),
        node: <TechStackSection key="stack" stack={stack} title={title} intro={section.intro} />,
      });
    }
    if (section.type === "contact" && letsTalk.visible) {
      // MSG-070: the Let's Talk block when MSG-011 has content; title and intro from the layout (OD-104). Not in the
      // navbar's section links (`inNav: false`): Contact Me points here instead (MSG-043).
      const title = section.title ?? SECTION_META.contact.label;
      rendered.push({
        type: "contact",
        id: "contact",
        label: navLabelOf(SECTION_META.contact),
        node: (
          <LetsTalkSection
            key="contact"
            content={letsTalk.content}
            title={title}
            intro={section.intro}
          />
        ),
      });
    }
    if (section.type === "education" && education.items.length > 0) {
      // EDU-060: only visible entries (EDU-008); title and intro from the layout (OD-104).
      const title = section.title ?? SECTION_META.education.label;
      rendered.push({
        type: "education",
        id: "education",
        label: navLabelOf(SECTION_META.education),
        node: (
          <EducationSection
            key="education"
            entries={education.items}
            title={title}
            intro={section.intro}
          />
        ),
      });
    }
  }
  return rendered;
}

export default async function HomePage() {
  const [profile, settings, proofStats, layout, education] = await Promise.all([
    getPublishedProfile(),
    getSiteSettings(),
    getHeroProofStats(),
    getHomepageLayout(),
    getEducationHome(),
  ]);
  if (!profile) {
    return (
      <main>
        <HeroEmptyState
          siteTitle={settings.title}
          description={settings.description || undefined}
        />
      </main>
    );
  }
  const [sections, provided] = await Promise.all([
    layoutSections(layout.sections, education),
    contactHref(),
  ]);
  // MSG-043: Contact Me, the 390 mail button, the menu's "Let’s Talk" and the hero CTA go to the section on this page
  // while it renders, else to the contact link (the Contact page), else they are left out.
  const contactTarget = sections.some((s) => s.id === "contact")
    ? "#contact"
    : provided === "/contact"
      ? "/contact"
      : undefined;
  // EDU-075: the credentials of the rendered section only (off with the SEO "Structured data" switch, OD-81).
  const educationJsonLd =
    settings.seo.structuredDataEnabled && sections.some((s) => s.id === "education")
      ? education.jsonLd
      : null;
  return (
    <>
      {/* PRO-041: the navbar lists only the sections this page renders; MSG-040: never an `inNav: false` one. */}
      <HomeNavbar
        sections={navbarSectionsOf(sections)}
        profile={toNavbarProfile(profile)}
        resumeHref={profile.resumeUrl}
        contactHref={contactTarget}
      />
      {educationJsonLd ? <JsonLd data={educationJsonLd} /> : null}
      <main>
        <HeroSection
          profile={profile}
          accent={settings.accent as ThemeAccent}
          proofStats={proofStats}
          contactHref={contactTarget}
        />
        {sections.map((s) => s.node)}
      </main>
    </>
  );
}
