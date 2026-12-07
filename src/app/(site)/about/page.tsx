import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { EducationSection, getEducationHome } from "@/features/education";
import { ExperienceSection, getExperienceTimeline } from "@/features/experience";
import {
  AboutActions,
  aboutJsonLd,
  buildPageMetadata,
  getContactHref,
  getPublicPage,
  PageBody,
  PageHeader,
  PageHeaderDivider,
} from "@/features/pages";
import { getPublishedProfile, toPublicProfilePayload } from "@/features/profile";
import {
  getHomepageLayout,
  getRenderedSections,
  SECTION_META,
  type SectionType,
} from "@/features/sections";
import { JsonLd } from "@/features/seo";
import { getSiteSettings } from "@/features/site-settings";
import { getTechStackHome, TechStackSection } from "@/features/tech-stack";
import { getEnv } from "@/server/env";
import { isEmptyRichText } from "@/shared/lib/rich-text/normalize";
import { PageNavbar } from "../_pages/page-chrome";

export async function generateMetadata() {
  return buildPageMetadata("about", await getPublicPage("about"));
}

/** The About sections in drawn order (`2022:1839`, `2022:1927`, `2022:1948`), each with its About switch. */
const ABOUT_SECTIONS = [
  { id: "experience", option: "showExperience" },
  { id: "education", option: "showEducation" },
  { id: "stack", option: "showStack" },
] as const satisfies { id: SectionType; option: string }[];

/**
 * `/about` (PGS-080..PGS-083, PGS-103): Figma 1920 `2022:1742`, 1440 `2022:3054`, 768 `2022:4360`, 390 `2022:5618`.
 * The navbar row, the page header, a hatch divider and the page body (the rich text, then the actions), then the
 * Experience, Education and Tech Stack sections in drawn order, each only while switched on in the About editor and
 * rendered on the home page (the presence registry, PGS-063: shown in the layout and with content), with the layout's
 * titles and intros (OD-104); the footer comes from the site layout. Without body text and actions the body row and
 * its divider are left out. Static: tagged cached reads only (PGS-113); while the page is not public the proxy answers
 * 404 first (PGS-072), the `notFound()` here is the backstop.
 */
export default async function AboutPage() {
  const page = await getPublicPage("about");
  if (!page) notFound();
  const [profile, contactHref, layout, settings] = await Promise.all([
    getPublishedProfile(),
    getContactHref(),
    getHomepageLayout(),
    getSiteSettings(),
  ]);
  const rendered = await getRenderedSections({ readLayout: async () => layout });
  const options = page.options;
  const shown: SectionType[] = ABOUT_SECTIONS.filter(
    ({ id, option }) => (options?.[option] ?? true) && rendered.some((s) => s.id === id),
  ).map(({ id }) => id);
  const has = (id: SectionType) => shown.includes(id);
  const [timeline, education, stack] = await Promise.all([
    has("experience") ? getExperienceTimeline() : null,
    has("education") ? getEducationHome() : null,
    has("stack") ? getTechStackHome() : null,
  ]);
  const copy = (id: SectionType) => {
    const config = layout.sections.find((section) => section.type === id);
    return { title: config?.title ?? SECTION_META[id].label, intro: config?.intro };
  };
  const sections: ReactNode[] = shown.map((id) => {
    const { title, intro } = copy(id);
    if (id === "experience" && timeline)
      return <ExperienceSection key={id} roles={timeline.roles} title={title} intro={intro} />;
    if (id === "education" && education)
      return <EducationSection key={id} entries={education.items} title={title} intro={intro} />;
    if (id === "stack" && stack)
      return <TechStackSection key={id} stack={stack} title={title} intro={intro} />;
    return null;
  });
  const actions = (
    <AboutActions resumeHref={profile?.resumeUrl ?? null} contactHref={contactHref} />
  );
  // An About with only an intro may store an empty document: no rich text then (PGS-082).
  const body = page.body && !isEmptyRichText(page.body) ? page.body : null;
  const hasActions = Boolean(profile?.resumeUrl || contactHref);
  const jsonLd =
    settings.seo.structuredDataEnabled && profile
      ? aboutJsonLd(toPublicProfilePayload(profile), getEnv().NEXT_PUBLIC_SITE_URL)
      : null;
  return (
    <>
      <PageNavbar />
      {jsonLd ? <JsonLd data={jsonLd} /> : null}
      <main>
        <PageHeader title={page.title} intro={page.intro} />
        {body || hasActions ? (
          <>
            <PageHeaderDivider />
            <PageBody doc={body} mediaBaseUrl={page.mediaBaseUrl}>
              {actions}
            </PageBody>
          </>
        ) : null}
        {sections}
      </main>
    </>
  );
}
