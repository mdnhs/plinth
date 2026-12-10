import { render } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { HomepageLayout } from "@/features/sections";
import { normaliseCalendar } from "../lib/calendar";
import type { GithubHomeView } from "../server/home";
import { FIGMA_LOGIN, figmaResponse } from "./support/figma-calendar";

vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: () => {},
  revalidatePath: () => {},
}));
vi.mock("@/features/cover-backgrounds/client", () => ({
  CoverBackgroundCanvas: () => <div data-testid="cover-canvas" />,
}));

const { HeroSection, resolveHeroProofStats } = await import("@/features/profile");
const { defaultHomepageLayout } = await import("@/features/sections");
const { GithubSection } = await import("../components/public/github-section");
const { registerGithubHooks } = await import("../server/registrations");

const PROFILE = `https://github.com/${FIGMA_LOGIN}`;
const calendar = normaliseCalendar(figmaResponse(), FIGMA_LOGIN);
const views: Exclude<GithubHomeView, { state: "absent" }>[] = [
  {
    state: "ready",
    username: FIGMA_LOGIN,
    profileUrl: PROFILE,
    calendar,
    total: calendar.total,
    fetchedAt: "2026-11-23T10:00:00.000Z",
  },
  { state: "pending", username: FIGMA_LOGIN, profileUrl: PROFILE },
  { state: "error", username: FIGMA_LOGIN, profileUrl: PROFILE },
];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("rendering never calls GitHub", () => {
  it("[GHB-069] the section in every state and the hero with the GitHub stat render with a fetch that throws", async () => {
    const fetchMock = vi.fn(() => {
      throw new Error("no network in render");
    });
    vi.stubGlobal("fetch", fetchMock);
    for (const view of views) {
      const html = renderToStaticMarkup(
        <GithubSection view={view} title="GitHub Contributions" intro="Intro." />,
      );
      expect(html).toContain('id="github"');
    }
    const layout: HomepageLayout = defaultHomepageLayout();
    registerGithubHooks({ readHome: async () => views[0]!, readLayout: async () => layout });
    const stats = await resolveHeroProofStats();
    expect(stats).toContainEqual({ value: "1,045", label: "GitHub contributions this year" });
    const { container } = render(
      <HeroSection
        profile={
          {
            fullName: "Test Owner",
            location: "Somewhere",
            headline: "Engineer",
            tagline: "Builds things",
            bio: "A bio",
            avatarKey: null,
            avatarVariants: [],
            resumeKey: null,
            resumeFileName: null,
            resumeSizeBytes: null,
            resumeUploadedAt: null,
            primaryCtaLabel: "Contact",
            secondaryCtaLabel: "Resume",
            coverBgKey: "PatternWaves",
            coverBgConfig: { useBrandColors: true, speed: 40, intensity: 70, pauseOffscreen: true },
            showStatusBadge: true,
            openToWork: false,
            socialLinks: [],
            avatarUrl: null,
            resumeUrl: null,
            publishedAt: new Date(0),
            version: 1,
            updatedAt: null,
            currentCompany: null,
          } as Parameters<typeof HeroSection>[0]["profile"]
        }
        proofStats={stats}
      />,
    );
    expect(container).toHaveTextContent("GitHub contributions this year");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
