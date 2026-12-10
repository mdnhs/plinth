import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getPublishedProfile = vi.fn();
const getSiteSettings = vi.fn();
const getHeroProofStats = vi.fn();
const getExperienceTimeline = vi.fn();
const getHomepageLayout = vi.fn();
const getHomeProjects = vi.fn();
const getEducationHome = vi.fn();
const getTechStackHome = vi.fn();
const getBlogHome = vi.fn();
const getTestimonialsHome = vi.fn();
const getGithubSectionView = vi.fn();
const getLetsTalkHome = vi.fn();
const contactHref = vi.fn();

vi.mock("@/features/experience", () => ({
  getExperienceTimeline: () => getExperienceTimeline(),
  ExperienceSection: (props: { title: string; intro?: string; roles: unknown[] }) => (
    <section data-testid="experience" data-props={JSON.stringify(props)} />
  ),
}));
vi.mock("@/features/education", () => ({
  getEducationHome: () => getEducationHome(),
  EducationSection: (props: { title: string; intro?: string; entries: unknown[] }) => (
    <section data-testid="education" data-props={JSON.stringify(props)} />
  ),
}));
vi.mock("@/features/tech-stack", () => ({
  getTechStackHome: () => getTechStackHome(),
  TechStackSection: (props: { title: string; intro?: string; stack: unknown }) => (
    <section data-testid="stack" data-props={JSON.stringify(props)} />
  ),
}));
vi.mock("@/features/github", () => ({
  getGithubSectionView: () => getGithubSectionView(),
  GithubSection: (props: { title: string; intro?: string; view: unknown }) => (
    <section data-testid="github" data-props={JSON.stringify(props)} />
  ),
}));
vi.mock("@/features/testimonials", () => ({
  getTestimonialsHome: () => getTestimonialsHome(),
  TestimonialsSection: (props: { title: string; intro?: string; items: unknown[] }) => (
    <section data-testid="testimonials" data-props={JSON.stringify(props)} />
  ),
}));
vi.mock("@/features/messages", () => ({
  getLetsTalkHome: () => getLetsTalkHome(),
  contactHref: () => contactHref(),
  LetsTalkSection: (props: { title: string; intro?: string }) => (
    <section data-testid="contact" data-props={JSON.stringify(props)} />
  ),
}));
vi.mock("@/features/projects", () => ({
  getHomeProjects: () => getHomeProjects(),
  toProjectCardData: (p: { slug: string }) => ({ slug: p.slug }),
  ProjectsSection: (props: { title: string; intro?: string; projects: unknown[] }) => (
    <section data-testid="projects" data-props={JSON.stringify(props)} />
  ),
}));
vi.mock("@/features/blog", () => ({
  getBlogHome: () => getBlogHome(),
  BlogSection: (props: { title: string; intro?: string; posts: unknown[] }) => (
    <section data-testid="blog" data-props={JSON.stringify(props)} />
  ),
}));
vi.mock("@/features/sections", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/features/sections")>();
  // The real presence registry (PGS-063) over the mocked layout. The providers stand in for the slices' registrations
  // (each proven in its feature's `*-presence.test.ts`): a section is present while its home data has an item.
  real.registerSectionPresence(
    "experience",
    async () => (await getExperienceTimeline()).roles.length > 0,
  );
  real.registerSectionPresence("projects", async () => (await getHomeProjects()).length > 0);
  real.registerSectionPresence(
    "education",
    async () => (await getEducationHome()).items.length > 0,
  );
  real.registerSectionPresence("stack", async () => (await getTechStackHome()).groups.length > 0);
  real.registerSectionPresence("blog", async () => (await getBlogHome()).posts.length > 0);
  real.registerSectionPresence(
    "testimonials",
    async () => (await getTestimonialsHome()).length > 0,
  );
  real.registerSectionPresence("contact", async () => (await getLetsTalkHome()).visible);
  real.registerSectionPresence(
    "github",
    async () => (await getGithubSectionView()).state !== "absent",
  );
  return {
    getHomepageLayout: () => getHomepageLayout(),
    // The page passes its own layout read (`readLayout`); without one the mocked layout is read.
    getRenderedSections: (deps?: Parameters<typeof real.getRenderedSections>[0]) =>
      real.getRenderedSections(deps ?? { readLayout: () => getHomepageLayout() }),
    // The real labels (a plain constant) and label helper, so the section title and navbar label are the shipped ones.
    SECTION_META: real.SECTION_META,
    navbarSectionsOf: real.navbarSectionsOf,
  };
});

vi.mock("@/features/profile", () => ({
  getPublishedProfile: () => getPublishedProfile(),
  getHeroProofStats: () => getHeroProofStats(),
  toNavbarProfile: (p: { fullName: string }) => ({ name: p.fullName }),
  HeroSection: ({
    profile,
    proofStats,
    contactHref: heroContact,
  }: {
    profile: { fullName: string };
    proofStats: { value: string; label: string }[];
    contactHref?: string;
  }) => (
    <section
      data-testid="hero"
      data-stats={JSON.stringify(proofStats)}
      data-contact={heroContact ?? ""}
    >
      {profile.fullName}
    </section>
  ),
  // The real component is covered in src/features/profile/__tests__/hero-empty-state.test.tsx.
  HeroEmptyState: (props: { siteTitle: string; description?: string }) => (
    <section data-testid="empty" data-props={JSON.stringify(props)} />
  ),
}));
vi.mock("@/features/profile/client", () => ({
  HomeNavbar: (props: { sections: unknown[]; profile: { name: string } }) => (
    <div data-testid="navbar" data-props={JSON.stringify(props)} />
  ),
}));
vi.mock("@/features/site-settings", () => ({ getSiteSettings: () => getSiteSettings() }));
vi.mock("@/features/seo", () => ({
  buildMetadata: (input: { path: string; description?: string }) => input,
  JsonLd: ({ data }: { data: Record<string, unknown> }) => (
    <script data-testid="json-ld" type="application/ld+json">
      {JSON.stringify(data)}
    </script>
  ),
}));

const { default: HomePage, generateMetadata } = await import("./page");

const settings = (description = "", structuredDataEnabled = true) => ({
  title: "My Site",
  description,
  accent: "green",
  mode: "system",
  seo: { structuredDataEnabled },
});

const allTypes = [
  "experience",
  "github",
  "projects",
  "stack",
  "education",
  "blog",
  "testimonials",
  "contact",
] as const;
const layout = (over: Record<string, object> = {}) => ({
  version: 1,
  updatedAt: null,
  sections: allTypes.map((type) => ({ type, visible: true, ...over[type] })),
});

const DISPLAY = {
  autoScroll: false,
  showNames: true,
  grayscaleUntilHover: false,
  scrollSpeed: "slow",
};

describe("public home page", () => {
  beforeEach(() => {
    getPublishedProfile.mockReset();
    getSiteSettings.mockReset();
    getHeroProofStats.mockReset();
    getHeroProofStats.mockResolvedValue([]);
    getExperienceTimeline.mockReset();
    getExperienceTimeline.mockResolvedValue({ roles: [], stats: {} });
    getHomepageLayout.mockReset();
    getHomepageLayout.mockResolvedValue(layout());
    getHomeProjects.mockReset();
    getHomeProjects.mockResolvedValue([]);
    getEducationHome.mockReset();
    getEducationHome.mockResolvedValue({ items: [], jsonLd: null });
    getTechStackHome.mockReset();
    getTechStackHome.mockResolvedValue({ groups: [], display: DISPLAY });
    getBlogHome.mockReset();
    getBlogHome.mockResolvedValue({ posts: [] });
    getTestimonialsHome.mockReset();
    getTestimonialsHome.mockResolvedValue([]);
    getGithubSectionView.mockReset();
    getGithubSectionView.mockResolvedValue({ state: "absent" });
    getLetsTalkHome.mockReset();
    getLetsTalkHome.mockResolvedValue({ content: {}, visible: false });
    contactHref.mockReset();
    contactHref.mockResolvedValue(null);
  });

  it("[MSG-070] the Let's Talk section renders last with the layout's title and intro while it has content; never in the navbar links", async () => {
    getPublishedProfile.mockResolvedValue({ fullName: "Alex Rivera" });
    getSiteSettings.mockResolvedValue(settings());
    getTechStackHome.mockResolvedValue({
      groups: [{ name: "G", technologies: [] }],
      display: DISPLAY,
    });
    getLetsTalkHome.mockResolvedValue({ content: {}, visible: true });
    getHomepageLayout.mockResolvedValue(
      layout({ contact: { title: "Let's Talk", intro: "Have a role in mind?" } }),
    );
    const { container } = render(await HomePage());
    const ids = Array.from(container.querySelectorAll("main > section")).map(
      (el) => (el as HTMLElement).dataset.testid,
    );
    expect(ids.at(-1)).toBe("contact");
    expect(JSON.parse(screen.getByTestId("contact").dataset.props!)).toMatchObject({
      title: "Let's Talk",
      intro: "Have a role in mind?",
    });
    const navbar = JSON.parse(screen.getByTestId("navbar").dataset.props!);
    expect(navbar.sections.map((s: { id: string }) => s.id)).not.toContain("contact");
  });

  it("[MSG-011] an empty Let's Talk (no block to show) or a hidden layout entry renders no section", async () => {
    getPublishedProfile.mockResolvedValue({ fullName: "Alex Rivera" });
    getSiteSettings.mockResolvedValue(settings());
    getLetsTalkHome.mockResolvedValue({ content: {}, visible: false });
    render(await HomePage());
    expect(screen.queryByTestId("contact")).toBeNull();
    getLetsTalkHome.mockResolvedValue({ content: {}, visible: true });
    getHomepageLayout.mockResolvedValue(layout({ contact: { visible: false } }));
    render(await HomePage());
    expect(screen.queryByTestId("contact")).toBeNull();
  });

  it("[MSG-043] Contact Me and the hero CTA: #contact with the section, else the Contact page, else none", async () => {
    getPublishedProfile.mockResolvedValue({ fullName: "Alex Rivera" });
    getSiteSettings.mockResolvedValue(settings());
    const contactOf = () => ({
      nav: JSON.parse(screen.getByTestId("navbar").dataset.props!).contactHref,
      hero: screen.getByTestId("hero").dataset.contact,
    });
    getLetsTalkHome.mockResolvedValue({ content: {}, visible: true });
    contactHref.mockResolvedValue("/contact");
    const first = render(await HomePage());
    expect(contactOf()).toEqual({ nav: "#contact", hero: "#contact" });
    first.unmount();
    getHomepageLayout.mockResolvedValue(layout({ contact: { visible: false } }));
    const second = render(await HomePage());
    expect(contactOf()).toEqual({ nav: "/contact", hero: "/contact" });
    second.unmount();
    contactHref.mockResolvedValue(null);
    render(await HomePage());
    expect(contactOf()).toEqual({ nav: undefined, hero: "" });
  });

  it("[PRO-041] with no published profile it renders a neutral empty state from the site title only", async () => {
    getPublishedProfile.mockResolvedValue(null);
    getSiteSettings.mockResolvedValue(settings());
    render(await HomePage());
    expect(screen.queryByTestId("hero")).toBeNull();
    expect(screen.queryByTestId("navbar")).toBeNull();
    expect(JSON.parse(screen.getByTestId("empty").dataset.props!)).toEqual({
      siteTitle: "My Site",
    });

    getSiteSettings.mockResolvedValue(settings("About this site"));
    render(await HomePage());
    expect(JSON.parse(screen.getAllByTestId("empty")[1]!.dataset.props!)).toEqual({
      siteTitle: "My Site",
      description: "About this site",
    });
  });

  it("[PRO-041] with a published profile it renders the hero", async () => {
    getPublishedProfile.mockResolvedValue({ fullName: "Published Owner", bio: "A published bio" });
    getSiteSettings.mockResolvedValue(settings());
    render(await HomePage());
    expect(screen.getByTestId("hero")).toHaveTextContent("Published Owner");
  });

  it("[PRO-046] passes the registered proof stats to the hero (none registered: an empty list)", async () => {
    getPublishedProfile.mockResolvedValue({ fullName: "Published Owner", bio: "" });
    getSiteSettings.mockResolvedValue(settings());
    render(await HomePage());
    expect(JSON.parse(screen.getByTestId("hero").dataset.stats!)).toEqual([]);

    getHeroProofStats.mockResolvedValue([{ value: "4", label: "case studies" }]);
    render(await HomePage());
    expect(JSON.parse(screen.getAllByTestId("hero")[1]!.dataset.stats!)).toEqual([
      { value: "4", label: "case studies" },
    ]);
  });

  it("[PRO-047] renders the home navbar with the published owner and only the sections on the page", async () => {
    getPublishedProfile.mockResolvedValue({ fullName: "Published Owner", bio: "" });
    getSiteSettings.mockResolvedValue(settings());
    render(await HomePage());
    expect(JSON.parse(screen.getByTestId("navbar").dataset.props!)).toEqual({
      sections: [],
      profile: { name: "Published Owner" },
    });
  });

  it("[PRO-044] metadata falls back to the site description when no profile is published", async () => {
    getPublishedProfile.mockResolvedValue(null);
    getSiteSettings.mockResolvedValue(settings("Site description"));
    expect(await generateMetadata()).toMatchObject({ description: "Site description" });

    getSiteSettings.mockResolvedValue(settings(""));
    expect((await generateMetadata()) as { description?: string }).toMatchObject({
      description: undefined,
    });

    getPublishedProfile.mockResolvedValue({ fullName: "Owner", bio: "Published bio" });
    expect(await generateMetadata()).toMatchObject({ description: "Published bio" });
  });

  it("[EXP-060] renders the Experience section with the layout intro and lists it in the navbar", async () => {
    getPublishedProfile.mockResolvedValue({ fullName: "Published Owner", bio: "" });
    getSiteSettings.mockResolvedValue(settings());
    getExperienceTimeline.mockResolvedValue({ roles: [{ slug: "a" }], stats: {} });
    getHomepageLayout.mockResolvedValue(layout({ experience: { intro: "Where I worked." } }));
    render(await HomePage());
    expect(JSON.parse(screen.getByTestId("experience").dataset.props!)).toEqual({
      roles: [{ slug: "a" }],
      title: "Experience",
      intro: "Where I worked.",
    });
    expect(JSON.parse(screen.getByTestId("navbar").dataset.props!).sections).toEqual([
      { id: "experience", label: "Experience" },
    ]);
    // After the hero, in page order.
    expect(screen.getByTestId("hero").nextElementSibling).toBe(screen.getByTestId("experience"));
  });

  it("[EXP-060] no section and no navbar link when the layout hides it or no role is shown", async () => {
    getPublishedProfile.mockResolvedValue({ fullName: "Published Owner", bio: "" });
    getSiteSettings.mockResolvedValue(settings());
    getExperienceTimeline.mockResolvedValue({ roles: [{ slug: "a" }], stats: {} });
    getHomepageLayout.mockResolvedValue(layout({ experience: { visible: false } }));
    const { unmount } = render(await HomePage());
    expect(screen.queryByTestId("experience")).toBeNull();
    expect(JSON.parse(screen.getByTestId("navbar").dataset.props!).sections).toEqual([]);
    unmount();

    getHomepageLayout.mockResolvedValue(layout());
    getExperienceTimeline.mockResolvedValue({ roles: [], stats: {} });
    render(await HomePage());
    expect(screen.queryByTestId("experience")).toBeNull();
  });

  it("[PRJ-060] renders the Projects section at its layout position with the layout intro and a navbar link", async () => {
    getPublishedProfile.mockResolvedValue({ fullName: "Published Owner", bio: "" });
    getSiteSettings.mockResolvedValue(settings());
    getExperienceTimeline.mockResolvedValue({ roles: [{ slug: "a" }], stats: {} });
    getHomeProjects.mockResolvedValue([{ slug: "skyvoya" }]);
    getHomepageLayout.mockResolvedValue(layout({ projects: { intro: "Selected work." } }));
    render(await HomePage());
    expect(JSON.parse(screen.getByTestId("projects").dataset.props!)).toEqual({
      projects: [{ slug: "skyvoya" }],
      title: "Projects",
      intro: "Selected work.",
    });
    expect(JSON.parse(screen.getByTestId("navbar").dataset.props!).sections).toEqual([
      { id: "experience", label: "Experience" },
      { id: "projects", label: "Projects" },
    ]);
    expect(screen.getByTestId("experience").nextElementSibling).toBe(
      screen.getByTestId("projects"),
    );
  });

  it("[PRJ-060] follows the layout order and skips the section when hidden or no project is shown", async () => {
    getPublishedProfile.mockResolvedValue({ fullName: "Published Owner", bio: "" });
    getSiteSettings.mockResolvedValue(settings());
    getExperienceTimeline.mockResolvedValue({ roles: [{ slug: "a" }], stats: {} });
    getHomeProjects.mockResolvedValue([{ slug: "skyvoya" }]);
    const reordered = layout();
    reordered.sections.reverse();
    getHomepageLayout.mockResolvedValue(reordered);
    const first = render(await HomePage());
    expect(screen.getByTestId("hero").nextElementSibling).toBe(screen.getByTestId("projects"));
    first.unmount();

    getHomepageLayout.mockResolvedValue(layout({ projects: { visible: false } }));
    const hidden = render(await HomePage());
    expect(screen.queryByTestId("projects")).toBeNull();
    expect(JSON.parse(screen.getByTestId("navbar").dataset.props!).sections).toEqual([
      { id: "experience", label: "Experience" },
    ]);
    hidden.unmount();

    getHomepageLayout.mockResolvedValue(layout());
    getHomeProjects.mockResolvedValue([]);
    render(await HomePage());
    expect(screen.queryByTestId("projects")).toBeNull();
  });

  const credentials = { "@type": "ItemList", itemListElement: [] };
  const withEducation = () => {
    getPublishedProfile.mockResolvedValue({ fullName: "Published Owner", bio: "" });
    getExperienceTimeline.mockResolvedValue({ roles: [{ slug: "a" }], stats: {} });
    getEducationHome.mockResolvedValue({ items: [{ degree: "BSc" }], jsonLd: credentials });
  };

  it("[EDU-060] renders the Education section at its layout position with the layout intro and a navbar link", async () => {
    withEducation();
    getSiteSettings.mockResolvedValue(settings());
    getHomepageLayout.mockResolvedValue(layout({ education: { intro: "Training." } }));
    render(await HomePage());
    expect(JSON.parse(screen.getByTestId("education").dataset.props!)).toEqual({
      entries: [{ degree: "BSc" }],
      title: "Education",
      intro: "Training.",
    });
    expect(JSON.parse(screen.getByTestId("navbar").dataset.props!).sections).toEqual([
      { id: "experience", label: "Experience" },
      { id: "education", label: "Education" },
    ]);
    expect(screen.getByTestId("experience").nextElementSibling).toBe(
      screen.getByTestId("education"),
    );
  });

  it("[EDU-065] no section and no navbar link when the layout hides it or no entry is visible", async () => {
    withEducation();
    getSiteSettings.mockResolvedValue(settings());
    getHomepageLayout.mockResolvedValue(layout({ education: { visible: false } }));
    const hidden = render(await HomePage());
    expect(screen.queryByTestId("education")).toBeNull();
    expect(JSON.parse(screen.getByTestId("navbar").dataset.props!).sections).toEqual([
      { id: "experience", label: "Experience" },
    ]);
    hidden.unmount();
    getHomepageLayout.mockResolvedValue(layout());
    getEducationHome.mockResolvedValue({ items: [], jsonLd: null });
    render(await HomePage());
    expect(screen.queryByTestId("education")).toBeNull();
  });

  it("[EDU-075] renders the credential JSON-LD with the Structured data switch on", async () => {
    withEducation();
    getSiteSettings.mockResolvedValue(settings());
    render(await HomePage());
    expect(JSON.parse(screen.getByTestId("json-ld").textContent!)).toEqual(credentials);
  });

  it("[EDU-075] renders no JSON-LD with the switch off or the section hidden", async () => {
    withEducation();
    getSiteSettings.mockResolvedValue(settings("", false));
    const off = render(await HomePage());
    expect(screen.queryByTestId("json-ld")).toBeNull();
    off.unmount();
    getSiteSettings.mockResolvedValue(settings());
    getHomepageLayout.mockResolvedValue(layout({ education: { visible: false } }));
    render(await HomePage());
    expect(screen.queryByTestId("json-ld")).toBeNull();
  });
  const stack = {
    groups: [{ name: "Frontend", items: [{ name: "React", monogram: "R", logo: null }] }],
    display: DISPLAY,
  };

  it("[TEC-060] renders the Tech Stack section at its layout position with the layout title and intro; the navbar says Stack", async () => {
    withEducation();
    getSiteSettings.mockResolvedValue(settings());
    getTechStackHome.mockResolvedValue(stack);
    getHomepageLayout.mockResolvedValue(
      layout({ stack: { title: "Tech Stack", intro: "Tools I use." } }),
    );
    render(await HomePage());
    expect(JSON.parse(screen.getByTestId("stack").dataset.props!)).toEqual({
      stack,
      title: "Tech Stack",
      intro: "Tools I use.",
    });
    // The mocked layout lists every type (sectionTypes order); only Experience, Stack and Education have content.
    expect(JSON.parse(screen.getByTestId("navbar").dataset.props!).sections).toEqual([
      { id: "experience", label: "Experience" },
      { id: "stack", label: "Stack" },
      { id: "education", label: "Education" },
    ]);
    expect(screen.getByTestId("experience").nextElementSibling).toBe(screen.getByTestId("stack"));
    expect(screen.getByTestId("stack").nextElementSibling).toBe(screen.getByTestId("education"));
  });

  it("[TEC-060] without a layout title the section title is the section label", async () => {
    withEducation();
    getSiteSettings.mockResolvedValue(settings());
    getTechStackHome.mockResolvedValue(stack);
    render(await HomePage());
    expect(JSON.parse(screen.getByTestId("stack").dataset.props!).title).toBe("Tech stack");
  });

  it("[TEC-066] no section and no navbar link when the layout hides it or no technology is visible", async () => {
    withEducation();
    getSiteSettings.mockResolvedValue(settings());
    getTechStackHome.mockResolvedValue(stack);
    getHomepageLayout.mockResolvedValue(layout({ stack: { visible: false } }));
    const hidden = render(await HomePage());
    expect(screen.queryByTestId("stack")).toBeNull();
    expect(
      JSON.parse(screen.getByTestId("navbar").dataset.props!).sections.map(
        (s: { id: string }) => s.id,
      ),
    ).not.toContain("stack");
    hidden.unmount();
    getHomepageLayout.mockResolvedValue(layout());
    getTechStackHome.mockResolvedValue({ groups: [], display: DISPLAY });
    render(await HomePage());
    expect(screen.queryByTestId("stack")).toBeNull();
    expect(
      JSON.parse(screen.getByTestId("navbar").dataset.props!).sections.map(
        (s: { id: string }) => s.id,
      ),
    ).not.toContain("stack");
  });

  it("[TEC-075] the Tech Stack section adds no JSON-LD (only Education's credentials are emitted)", async () => {
    withEducation();
    getSiteSettings.mockResolvedValue(settings());
    getTechStackHome.mockResolvedValue(stack);
    render(await HomePage());
    const blocks = screen.getAllByTestId("json-ld");
    expect(blocks).toHaveLength(1);
    expect(JSON.parse(blocks[0]!.textContent!)).toEqual(credentials);
    expect(blocks[0]!.textContent).not.toContain("React");
  });

  it("[PGS-063] the navbar lists exactly the sections the page renders, in page order", async () => {
    getPublishedProfile.mockResolvedValue({ fullName: "Published Owner", bio: "" });
    getSiteSettings.mockResolvedValue(settings());
    const cases: Array<[Record<string, object>, boolean, boolean, boolean]> = [
      [{}, true, true, true],
      [{}, false, true, true],
      [{ projects: { visible: false } }, true, true, true],
      [{ experience: { visible: false } }, true, false, true],
      [{}, true, true, false],
      [{}, false, false, false],
    ];
    for (const [over, roles, projects, entries] of cases) {
      getExperienceTimeline.mockResolvedValue({ roles: roles ? [{ slug: "a" }] : [], stats: {} });
      getHomeProjects.mockResolvedValue(projects ? [{ slug: "p" }] : []);
      getEducationHome.mockResolvedValue({
        items: entries ? [{ degree: "BSc" }] : [],
        jsonLd: null,
      });
      const reordered = layout(over);
      reordered.sections.reverse();
      for (const order of [layout(over), reordered]) {
        getHomepageLayout.mockResolvedValue(order);
        const { container, unmount } = render(await HomePage());
        const onPage = [...container.querySelectorAll("main > section")]
          .map((el) => (el as HTMLElement).dataset.testid)
          .filter((id) => id !== "hero");
        const navbar = JSON.parse(screen.getByTestId("navbar").dataset.props!).sections as {
          id: string;
        }[];
        expect(navbar.map((item) => item.id)).toEqual(onPage);
        unmount();
      }
    }
  });

  it("[PGS-063] the page reads the homepage layout once, so the navbar and the sections come from one layout", async () => {
    getPublishedProfile.mockResolvedValue({ fullName: "Published Owner", bio: "" });
    getSiteSettings.mockResolvedValue(settings());
    getExperienceTimeline.mockResolvedValue({ roles: [{ slug: "a" }], stats: {} });
    // A second read would see the other order; the single read keeps the navbar and the page on the first one.
    const reversed = layout();
    reversed.sections.reverse();
    getHomepageLayout.mockResolvedValueOnce(layout()).mockResolvedValue(reversed);
    render(await HomePage());
    expect(getHomepageLayout).toHaveBeenCalledTimes(1);
  });

  it("[BLG-060] renders the Blog section at its layout position with the layout intro and a navbar link", async () => {
    getPublishedProfile.mockResolvedValue({ fullName: "Published Owner", bio: "" });
    getSiteSettings.mockResolvedValue(settings());
    getExperienceTimeline.mockResolvedValue({ roles: [{ slug: "a" }], stats: {} });
    getBlogHome.mockResolvedValue({ posts: [{ slug: "post" }] });
    getHomepageLayout.mockResolvedValue(layout({ blog: { intro: "Notes." } }));
    render(await HomePage());
    expect(JSON.parse(screen.getByTestId("blog").dataset.props!)).toEqual({
      posts: [{ slug: "post" }],
      title: "Blog",
      intro: "Notes.",
    });
    expect(JSON.parse(screen.getByTestId("navbar").dataset.props!).sections).toEqual([
      { id: "experience", label: "Experience" },
      { id: "blog", label: "Blog" },
    ]);
    expect(screen.getByTestId("experience").nextElementSibling).toBe(screen.getByTestId("blog"));
  });

  it("[BLG-060] no section and no navbar link when the layout hides it or no post is on the home page", async () => {
    getPublishedProfile.mockResolvedValue({ fullName: "Published Owner", bio: "" });
    getSiteSettings.mockResolvedValue(settings());
    getBlogHome.mockResolvedValue({ posts: [{ slug: "post" }] });
    getHomepageLayout.mockResolvedValue(layout({ blog: { visible: false } }));
    const hidden = render(await HomePage());
    expect(screen.queryByTestId("blog")).toBeNull();
    expect(JSON.parse(screen.getByTestId("navbar").dataset.props!).sections).toEqual([]);
    hidden.unmount();
    getHomepageLayout.mockResolvedValue(layout());
    getBlogHome.mockResolvedValue({ posts: [] });
    render(await HomePage());
    expect(screen.queryByTestId("blog")).toBeNull();
  });

  const quotes = [
    {
      quote: "Reviews got faster.",
      name: "Hana Sato",
      role: "Engineering Lead",
      company: "Halcyon",
      roleLine: "Engineering Lead · Halcyon",
      initials: "HS",
      avatar: null,
    },
  ];

  it("[TST-060] renders the Testimonials section at its layout position with the layout title and intro", async () => {
    withEducation();
    getSiteSettings.mockResolvedValue(settings());
    getTestimonialsHome.mockResolvedValue(quotes);
    const order = layout({ testimonials: { intro: "What teammates say." } });
    // Testimonials between Projects and Education (the 1920 home order puts it right after Projects).
    const types = order.sections.map((s) => s.type);
    const moved = order.sections.splice(types.indexOf("testimonials"), 1)[0]!;
    order.sections.splice(types.indexOf("stack"), 0, moved);
    getHomepageLayout.mockResolvedValue(order);
    render(await HomePage());
    expect(JSON.parse(screen.getByTestId("testimonials").dataset.props!)).toEqual({
      items: quotes,
      title: "Testimonials",
      intro: "What teammates say.",
    });
    expect(screen.getByTestId("experience").nextElementSibling).toBe(
      screen.getByTestId("testimonials"),
    );
    expect(screen.getByTestId("testimonials").nextElementSibling).toBe(
      screen.getByTestId("education"),
    );
  });

  it("[TST-060] no section when the layout hides it or no testimonial is visible", async () => {
    withEducation();
    getSiteSettings.mockResolvedValue(settings());
    getTestimonialsHome.mockResolvedValue(quotes);
    getHomepageLayout.mockResolvedValue(layout({ testimonials: { visible: false } }));
    const hidden = render(await HomePage());
    expect(screen.queryByTestId("testimonials")).toBeNull();
    hidden.unmount();
    getHomepageLayout.mockResolvedValue(layout());
    getTestimonialsHome.mockResolvedValue([]);
    render(await HomePage());
    expect(screen.queryByTestId("testimonials")).toBeNull();
  });

  it("[TST-027] the rendered Testimonials section is never listed in the navbar", async () => {
    withEducation();
    getSiteSettings.mockResolvedValue(settings());
    getTestimonialsHome.mockResolvedValue(quotes);
    render(await HomePage());
    expect(screen.getByTestId("testimonials")).toBeInTheDocument();
    expect(
      JSON.parse(screen.getByTestId("navbar").dataset.props!).sections.map(
        (s: { id: string }) => s.id,
      ),
    ).toEqual(["experience", "education"]);
  });

  it("[TST-075] the Testimonials section adds no JSON-LD (only Education's credentials are emitted)", async () => {
    withEducation();
    getSiteSettings.mockResolvedValue(settings());
    getTestimonialsHome.mockResolvedValue(quotes);
    render(await HomePage());
    const blocks = screen.getAllByTestId("json-ld");
    expect(blocks).toHaveLength(1);
    expect(blocks[0]!.textContent).not.toContain("Hana Sato");
    expect(blocks[0]!.textContent).not.toContain("Reviews got faster.");
  });
  const githubView = {
    state: "pending",
    username: "alexrivera",
    profileUrl: "https://github.com/alexrivera",
  };

  it("[GHB-060] renders the GitHub section after Experience with the layout title and intro and a navbar link", async () => {
    getPublishedProfile.mockResolvedValue({ fullName: "Published Owner", bio: "" });
    getSiteSettings.mockResolvedValue(settings());
    getExperienceTimeline.mockResolvedValue({ roles: [{ slug: "a" }], stats: {} });
    getGithubSectionView.mockResolvedValue(githubView);
    getHomepageLayout.mockResolvedValue(
      layout({
        github: {
          title: "GitHub Contributions",
          intro: "Day-to-day commits across work and side projects.",
        },
      }),
    );
    render(await HomePage());
    expect(JSON.parse(screen.getByTestId("github").dataset.props!)).toEqual({
      view: githubView,
      title: "GitHub Contributions",
      intro: "Day-to-day commits across work and side projects.",
    });
    expect(screen.getByTestId("experience").nextElementSibling).toBe(screen.getByTestId("github"));
    expect(JSON.parse(screen.getByTestId("navbar").dataset.props!).sections).toEqual([
      { id: "experience", label: "Experience" },
      { id: "github", label: "GitHub" },
    ]);
  });

  it("[GHB-060] without a layout title the section title is the section label", async () => {
    getPublishedProfile.mockResolvedValue({ fullName: "Published Owner", bio: "" });
    getSiteSettings.mockResolvedValue(settings());
    getGithubSectionView.mockResolvedValue(githubView);
    render(await HomePage());
    expect(JSON.parse(screen.getByTestId("github").dataset.props!).title).toBe(
      "GitHub contributions",
    );
  });

  it("[GHB-060] no section and no navbar link when the layout hides it or no username is saved (or the read failed)", async () => {
    getPublishedProfile.mockResolvedValue({ fullName: "Published Owner", bio: "" });
    getSiteSettings.mockResolvedValue(settings());
    getGithubSectionView.mockResolvedValue(githubView);
    getHomepageLayout.mockResolvedValue(layout({ github: { visible: false } }));
    const hidden = render(await HomePage());
    expect(screen.queryByTestId("github")).toBeNull();
    expect(JSON.parse(screen.getByTestId("navbar").dataset.props!).sections).toEqual([]);
    hidden.unmount();
    getHomepageLayout.mockResolvedValue(layout());
    // A saved username is required; a rejected read also arrives here as absent (GHB-003).
    getGithubSectionView.mockResolvedValue({ state: "absent" });
    render(await HomePage());
    expect(screen.queryByTestId("github")).toBeNull();
  });
});
