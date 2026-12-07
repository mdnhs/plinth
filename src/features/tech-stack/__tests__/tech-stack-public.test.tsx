import { render, screen, within } from "@testing-library/react";
import { axe } from "vitest-axe";
import { describe, expect, it } from "vitest";
import { TechStackSection } from "../components/public/tech-stack-section";
import { TechPill } from "../components/public/tech-pill";
import type { DisplaySettings, PublicTechStack } from "../schemas/tech-stack";

const display = (over: Partial<DisplaySettings> = {}): DisplaySettings => ({
  autoScroll: false,
  showNames: true,
  grayscaleUntilHover: false,
  scrollSpeed: "slow",
  ...over,
});

const LOGO = {
  url: "https://cdn.example.com/uploads/2026/r-w128.webp",
  url2x: "https://cdn.example.com/uploads/2026/r-w256.webp",
};

const stack = (over: Partial<DisplaySettings> = {}): PublicTechStack => ({
  groups: [
    {
      name: "Frontend",
      items: [
        { name: "Next.js", monogram: "A", logo: null },
        { name: "React", monogram: "R", logo: LOGO },
      ],
    },
    {
      name: "Backend & data",
      items: [
        { name: "REST APIs", monogram: "{ }", logo: null },
        { name: "বাংলা কোড", monogram: "বা", logo: null },
      ],
    },
  ],
  display: display(over),
});

const renderSection = (over: Partial<DisplaySettings> = {}) =>
  render(<TechStackSection stack={stack(over)} title="Tech Stack" intro="The tools." />);

describe("TechStackSection (public)", () => {
  it("[TEC-060] renders the section #stack with the layout title and intro, scroll margin for the sticky navbar", () => {
    const { container } = renderSection();
    const section = container.querySelector("section#stack")!;
    expect(section.className).toContain("scroll-mt-14");
    expect(within(section as HTMLElement).getByRole("heading", { level: 2 })).toHaveTextContent(
      "Tech Stack",
    );
    expect(section).toHaveTextContent("The tools.");
    expect(section.getAttribute("aria-labelledby")).toBe("stack-title");
  });

  it("[TEC-086] one list per group labelled by its group label, one item per technology", () => {
    renderSection();
    const lists = screen.getAllByRole("list");
    expect(lists).toHaveLength(2);
    expect(lists[0]).toHaveAccessibleName("Frontend");
    expect(lists[1]).toHaveAccessibleName("Backend & data");
    const names = (list: HTMLElement) =>
      within(list)
        .getAllByRole("listitem")
        .map((li) => li.querySelector('[data-slot="tech-pill-label"]')!.textContent);
    expect(names(lists[0]!)).toEqual(["Next.js", "React"]);
  });

  it("[TEC-062] a logo pill shows the -w128 logo (with the -w256 in the srcset) as a decorative 20px image", () => {
    render(<TechPill item={{ name: "React", monogram: "R", logo: LOGO }} />);
    const img = screen.getByRole("listitem").querySelector("img")!;
    expect(img).toHaveAttribute("alt", "");
    expect(img).toHaveAttribute("width", "20");
    expect(img).toHaveAttribute("height", "20");
    expect(img.getAttribute("srcset")).toContain("r-w128.webp");
    expect(img.getAttribute("srcset")).toContain("r-w256.webp");
    expect(screen.getByRole("listitem")).toHaveTextContent("React");
    expect(
      screen.getByRole("listitem").querySelector('[data-slot="tech-pill-monogram"]'),
    ).toBeNull();
  });

  it("[TEC-062] without a logo the monogram tile: Mono/Micro for up to 2 graphemes, Mono/Nano for 3", () => {
    const { rerender } = render(<TechPill item={{ name: "Redux", monogram: "Rx", logo: null }} />);
    const tile = () =>
      screen.getByRole("listitem").querySelector('[data-slot="tech-pill-monogram"]')!;
    expect(tile()).toHaveTextContent("Rx");
    expect(tile().className).toContain("text-mono-micro");
    expect(tile()).toHaveAttribute("aria-hidden", "true");
    rerender(<TechPill item={{ name: "REST APIs", monogram: "{ }", logo: null }} />);
    expect(tile()).toHaveTextContent("{ }");
    expect(tile().className).toContain("text-mono-nano");
    rerender(<TechPill item={{ name: "বাংলা কোড", monogram: "বা", logo: null }} />);
    expect(tile()).toHaveTextContent("বা");
    expect(tile().className).toContain("text-mono-micro");
  });

  it("[TEC-063] names off: no visible label, the name kept as visually hidden text and as the title", () => {
    render(<TechPill item={{ name: "React", monogram: "R", logo: LOGO }} showName={false} />);
    const pill = screen.getByRole("listitem");
    expect(pill).toHaveAttribute("title", "React");
    expect(pill.className).toContain("p-space-2");
    const label = pill.querySelector('[data-slot="tech-pill-label"]')!;
    expect(label.className).toContain("sr-only");
    expect(label).toHaveTextContent("React");
  });

  it("[TEC-063] grayscale applies to logos only and lifts while the group is hovered or holds focus", () => {
    const { rerender } = render(
      <TechPill item={{ name: "React", monogram: "R", logo: LOGO }} grayscale />,
    );
    const logo = screen.getByRole("listitem").querySelector('[data-slot="tech-pill-logo"]')!;
    for (const c of [
      "grayscale",
      "group-hover/tech:grayscale-0",
      "group-focus-within/tech:grayscale-0",
    ])
      expect(logo.className).toContain(c);
    rerender(<TechPill item={{ name: "Redux", monogram: "Rx", logo: null }} grayscale />);
    expect(
      screen.getByRole("listitem").querySelector('[data-slot="tech-pill-monogram"]')!.className,
    ).not.toContain("grayscale");
  });

  it("[TEC-064] auto-scroll renders the pills twice per group, the copy aria-hidden and inert, at the speed's duration", () => {
    for (const [speed, seconds] of [
      ["slow", "40s"],
      ["medium", "25s"],
      ["fast", "15s"],
    ] as const) {
      const { container, unmount } = renderSection({ autoScroll: true, scrollSpeed: speed });
      const tracks = container.querySelectorAll<HTMLElement>('[data-slot="tech-marquee-track"]');
      expect(tracks).toHaveLength(2);
      expect(tracks[0]!.style.getPropertyValue("--tech-marquee-duration")).toBe(seconds);
      const copies = tracks[0]!.querySelectorAll("ul");
      expect(copies).toHaveLength(2);
      expect(copies[1]).toHaveAttribute("aria-hidden", "true");
      expect(copies[1]!.hasAttribute("inert")).toBe(true);
      // Only the first copy is a labelled list in the accessibility tree.
      expect(screen.getAllByRole("list")).toHaveLength(2);
      unmount();
    }
  });

  it("[TEC-064] with auto-scroll off there is no moving line and no copy", () => {
    const { container } = renderSection();
    expect(container.querySelector('[data-slot="tech-marquee-track"]')).toBeNull();
    expect(container.querySelectorAll("ul")).toHaveLength(2);
  });

  it("[TEC-086] no axe violations (static, names off with grayscale, auto-scroll)", async () => {
    for (const over of [
      {},
      { showNames: false, grayscaleUntilHover: true },
      { autoScroll: true },
    ] as Partial<DisplaySettings>[]) {
      const { container, unmount } = renderSection(over);
      expect(await axe(container)).toHaveNoViolations();
      unmount();
    }
  });
});
