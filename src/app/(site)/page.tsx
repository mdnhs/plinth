import type { ReactNode } from "react";
import { BlogSection, getBlogHome } from "@/features/blog";
import { EducationSection, getEducationHome, type EducationHomeView } from "@/features/education";
import { ExperienceSection, getExperienceTimeline } from "@/features/experience";
import { getGithubSectionView, GithubSection } from "@/features/github";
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
  getRenderedSections,
  navbarSectionsOf,
  SECTION_META,
  type RenderedSection,
  type SectionConfig,
  type SectionType,
} from "@/features/sections";
import { buildMetadata, JsonLd } from "@/features/seo";
import { getTechStackHome, TechStackSection } from "@/features/tech-stack";
import { getSiteSettings } from "@/features/site-settings";
import { getTestimonialsHome, TestimonialsSection } from "@/features/testimonials";
import type { ThemeAccent } from "@/shared/lib/theme";

export async function generateMetadata() {
  const [settings, profile] = await Promise.all([getSiteSettings(), getPublishedProfile()]);
  return buildMetadata({
    path: "/",
    // PRO-044: the site description, else the published hero bio; nothing when neither exists.
    description: settings.description || profile?.bio || undefined,
  });
}

type HomeSection = { id: SectionType; node: ReactNode };

/**
 * The page sections after the hero (SEC-040, SEC-041): exactly the sections `getRenderedSections` lists (PGS-063:
 * layout order, shown by the layout, present by their slice's visibility rule), so the navbar, the footer menu and
 * the page cannot drift. The list is final: a listed section always renders (no second emptiness check here). Slices
 * without a public section yet register no presence and render nothing.
 */
async function homeSections(
  rendered: RenderedSection[],
  configs: SectionConfig[],
  education: EducationHomeView,
): Promise<HomeSection[]> {
  const has = (type: SectionType) => rendered.some((section) => section.id === type);
  const [timeline, github, projects, stack, blog, testimonials, letsTalk] = await Promise.all([
    has("experience") ? getExperienceTimeline() : null,
    has("github") ? getGithubSectionView() : null,
    has("projects") ? getHomeProjects() : null,
    has("stack") ? getTechStackHome() : null,
    has("blog") ? getBlogHome() : null,
    has("testimonials") ? getTestimonialsHome() : null,
    has("contact") ? getLetsTalkHome() : null,
  ]);
  const sections: HomeSection[] = [];
  for (const { id } of rendered) {
    const config = configs.find((section) => section.type === id);
    // OD-104: the title is the layout's override or the section label; the intro comes from the layout.
    const title = config?.title ?? SECTION_META[id].label;
    const intro = config?.intro;
    if (id === "experience" && timeline) {
      // EXP-060
      sections.push({
        id,
        node: <ExperienceSection key={id} roles={timeline.roles} title={title} intro={intro} />,
      });
    }
    if (id === "github" && github && github.state !== "absent") {
      // GHB-060: the calendar, the loading frame (pending) or the error frame for a saved username; the header suffix
      // is the username. A rejected read renders nothing for this request (GHB-003).
      sections.push({
        id,
        node: <GithubSection key={id} view={github} title={title} intro={intro} />,
      });
    }
    if (id === "projects" && projects) {
      // PRJ-060: at most four shown projects (PRJ-014).
      sections.push({
        id,
        node: (
          <ProjectsSection
            key={id}
            projects={projects.map(toProjectCardData)}
            title={title}
            intro={intro}
          />
        ),
      });
    }
    if (id === "stack" && stack) {
      // TEC-060, TEC-066: only visible technologies in non-empty groups (TEC-008); the navbar says "Stack" (navLabel,
      // OD-184, through the presence registry); title and intro from the layout (OD-104). No JSON-LD (TEC-075, OD-184).
      sections.push({
        id,
        node: <TechStackSection key={id} stack={stack} title={title} intro={intro} />,
      });
    }
    if (id === "testimonials" && testimonials) {
      // TST-060: only visible testimonials (TST-008). `inNav: false` (TST-027, OD-230): `navbarSectionsOf` leaves it
      // out of the navbar, the mobile menu and the footer; the `#testimonials` anchor stays. No JSON-LD (TST-075).
      sections.push({
        id,
        node: <TestimonialsSection key={id} items={testimonials} title={title} intro={intro} />,
      });
    }
    if (id === "education") {
      // EDU-060: only visible entries (EDU-008).
      sections.push({
        id,
        node: <EducationSection key={id} entries={education.items} title={title} intro={intro} />,
      });
    }
    if (id === "blog" && blog) {
      // BLG-060: up to three public posts with Show on homepage (BLG-012); present by the Blog presence provider.
      sections.push({
        id,
        node: <BlogSection key={id} posts={blog.posts} title={title} intro={intro} />,
      });
    }
    if (id === "contact" && letsTalk?.visible) {
      // MSG-070: the Let's Talk block when MSG-011 has content; present by the Messages presence provider (MSG-044).
      // Not in the navbar's section links (`inNav: false`): Contact Me points here instead (MSG-043).
      sections.push({
        id,
        node: <LetsTalkSection key={id} content={letsTalk.content} title={title} intro={intro} />,
      });
    }
  }
  return sections;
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
  // The layout read above is the one the presence registry uses, so both see the same section list.
  const [rendered, provided] = await Promise.all([
    getRenderedSections({ readLayout: async () => layout }),
    contactHref(),
  ]);
  const sections = await homeSections(rendered, layout.sections, education);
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
      {/* PRO-041, PGS-063: the navbar lists the rendered sections, the same list as the footer menu; TST-027: never an
          `inNav: false` one. */}
      <HomeNavbar
        sections={navbarSectionsOf(rendered)}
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
