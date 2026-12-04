import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getPublishedProfile = vi.fn();
const getSiteSettings = vi.fn();
const getHeroProofStats = vi.fn();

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
}));

const { default: HomePage, generateMetadata } = await import("./page");

const settings = (description = "") => ({
  title: "My Site",
  description,
  accent: "green",
  mode: "system",
});

describe("public home page", () => {
  beforeEach(() => {
    getPublishedProfile.mockReset();
    getSiteSettings.mockReset();
    getHeroProofStats.mockReset();
    getHeroProofStats.mockResolvedValue([]);
  });

  it("[PRO-041] with no published profile it renders a neutral empty state from the site title only", async () => {
    getPublishedProfile.mockResolvedValue(null);
    getSiteSettings.mockResolvedValue(settings());
    render(await HomePage());
    expect(screen.queryByTestId("hero")).toBeNull();
    expect(screen.queryByTestId("navbar")).toBeNull();
    expect(JSON.parse(screen.getByTestId("empty").dataset.props!)).toEqual({ siteTitle: "My Site" });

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
});
