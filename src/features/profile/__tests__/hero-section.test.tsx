import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { PublishedProfile } from "../schemas/profile";

vi.mock("@/features/cover-backgrounds/client", () => ({
  CoverBackgroundCanvas: () => <div data-testid="cover-canvas" />,
}));

const { HeroSection } = await import("../components/hero-section");

const base: PublishedProfile = {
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
} as PublishedProfile;

const slot = (c: HTMLElement, name: string) => c.querySelector(`[data-slot="${name}"]`);

describe("HeroSection", () => {
  it("[PRO-046] hides the proof stats row while no source has data", () => {
    const { container } = render(<HeroSection profile={base} />);
    expect(slot(container, "hero-proof-stats")).toBeNull();
  });

  it("[PRO-046] renders each stat as a value over its label, dividers between the desktop columns", () => {
    const stats = [
      { value: "4 yrs", label: "building" },
      { value: "2", label: "companies" },
      { value: "1,045", label: "contributions" },
      { value: "4", label: "case studies" },
    ];
    const { container } = render(<HeroSection profile={base} proofStats={stats} />);
    const row = slot(container, "hero-proof-stats")!;
    expect(row.tagName).toBe("DL");
    expect(row.className).toContain("border-t");
    const items = row.querySelectorAll('[data-slot="hero-proof-stat"]');
    expect(items).toHaveLength(4);
    items.forEach((item, i) => {
      expect(item.querySelector("dt")).toHaveTextContent(stats[i]!.label);
      expect(item.querySelector("dd")).toHaveTextContent(stats[i]!.value);
      expect(item.querySelector("dd")!.className).toContain("text-display-stat");
      // Desktop: a 1px left divider on every column but the first (Figma 2019:1871..1877).
      expect(item.className).toContain("md:not-first:border-l");
    });
  });

  it("[PRO-040] shows the status badge for open to work and for a current company, and hides it otherwise", () => {
    const { container, rerender } = render(<HeroSection profile={base} />);
    expect(slot(container, "profile-status-pill")).toBeNull();

    rerender(<HeroSection profile={{ ...base, openToWork: true }} />);
    expect(slot(container, "profile-status-pill")).toHaveTextContent("Open to work");

    rerender(<HeroSection profile={{ ...base, currentCompany: "Acme" }} />);
    expect(slot(container, "profile-status-pill")).toHaveTextContent("Currently at Acme");

    rerender(
      <HeroSection profile={{ ...base, currentCompany: "Acme", showStatusBadge: false }} />,
    );
    expect(slot(container, "profile-status-pill")).toBeNull();
  });

  it("[PRO-040] keeps the location on its own line at 390: the dot is desktop-only and decorative", () => {
    const { container } = render(<HeroSection profile={base} />);
    const dot = slot(container, "hero-role-dot")!;
    expect(dot).toHaveAttribute("aria-hidden", "true");
    expect(dot.className).toMatch(/(^| )hidden( |$)/);
    expect(dot.className).toContain("md:inline");
    expect(slot(container, "hero-role-location")!.className).toContain("flex-col");
    // The location icon is the 20px location-01 (Figma 2019:1853).
    const icon = slot(container, "hero-location")!.querySelector("svg")!;
    expect(icon.getAttribute("width")).toBe("20");
  });

  it("[PRO-040] lists only enabled social links, by platform name", () => {
    const profile = {
      ...base,
      socialLinks: [
        { id: "a", platform: "github", url: "https://github.com/x", enabled: true },
        { id: "b", platform: "linkedin", url: "https://linkedin.com/in/x", enabled: false },
        { id: "c", platform: "email", url: "x@example.com", enabled: true },
      ],
    } as PublishedProfile;
    render(<HeroSection profile={profile} />);
    const nav = screen.getByRole("navigation", { name: "Social links" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((l) => l.getAttribute("aria-label"))).toEqual(["GitHub", "Email"]);
    expect(links[1]).toHaveAttribute("href", "mailto:x@example.com");
  });

  it("[PRO-040] uses theme tokens only for the cover fill (no hex literal)", () => {
    const { container } = render(<HeroSection profile={base} />);
    expect(container.innerHTML).not.toMatch(/(bg|text|border)-\[#/);
    expect(slot(container, "hero-cover")!.className).toContain("bg-accent-950");
  });

  it("[MSG-043] without a contact href the hero has no primary CTA; with one it links there", () => {
    const { container, unmount } = render(<HeroSection profile={base} />);
    const ctas = slot(container, "hero-ctas") as HTMLElement;
    expect(within(ctas).queryByRole("link", { name: "Contact" })).toBeNull();
    // The secondary (Resume) button stays.
    expect(within(ctas).getByRole("button", { name: "Resume" })).toBeDisabled();
    unmount();

    const linked = render(<HeroSection profile={base} contactHref="#contact" />);
    const linkedCtas = slot(linked.container, "hero-ctas") as HTMLElement;
    expect(within(linkedCtas).getByRole("link", { name: "Contact" })).toHaveAttribute("href", "#contact");
  });
});
