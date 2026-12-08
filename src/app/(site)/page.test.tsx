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
const getTestimonialsHome = vi.fn();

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
vi.mock("@/features/testimonials", () => ({
  getTestimonialsHome: () => getTestimonialsHome(),
  TestimonialsSection: (props: { title: string; intro?: string; items: unknown[] }) => (
    <section data-testid="testimonials" data-props={JSON.stringify(props)} />
  ),
}));
vi.mock("@/features/projects", () => ({
  getHomeProjects: () => getHomeProjects(),
  toProjectCardData: (p: { slug: string }) => ({ slug: p.slug }),
  ProjectsSection: (props: { title: string; intro?: string; projects: unknown[] }) => (
    <section data-testid="projects" data-props={JSON.stringify(props)} />
  ),
}));
vi.mock("@/features/sections", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/features/sections")>();
  return {
    getHomepageLayout: () => getHomepageLayout(),
    // The real labels (a plain constant) and label helper, so the section title and navbar label are the shipped ones.
    SECTION_META: real.SECTION_META,
    navLabelOf: real.navLabelOf,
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
  }: {
    profile: { fullName: string };
    proofStats: { value: string; label: string }[];
  }) => (
    <section data-testid="hero" data-stats={JSON.stringify(proofStats)}>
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
    getTestimonialsHome.mockReset();
    getTestimonialsHome.mockResolvedValue([]);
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
    // Default layout order: experience, github, projects, stack, education, blog.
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
});
