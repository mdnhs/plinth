import { render, screen } from "@testing-library/react";
import { axe } from "vitest-axe";
import { describe, expect, it, vi } from "vitest";
import { ProjectCard } from "./project-card";
import { fittingPills } from "./stack-pills";

const image = {
  src: "/design-system/project-screenshot.png",
  width: 1536,
  height: 1024,
  alt: "Shot",
};
const base = {
  title: "Project",
  description: "Description",
  tags: ["A", "B", "C", "D"],
  meta: "FRONTEND LEAD · 2025",
  impact: "B2C + B2B platforms",
};

describe("ProjectCard", () => {
  it("[DSN-036] shows meta, title, description, impact and the screenshot", () => {
    render(<ProjectCard {...base} image={image} />);
    expect(screen.getByRole("heading", { name: "Project" })).toBeTruthy();
    expect(screen.getByText("FRONTEND LEAD · 2025")).toBeTruthy();
    expect(screen.getByText("Description")).toBeTruthy();
    expect(screen.getByText("B2C + B2B platforms")).toBeTruthy();
    expect(screen.getByRole("img", { name: "Shot" })).toBeTruthy();
  });

  it("[DSN-036] shows three tags and a +N count for the rest, naming them for screen readers", () => {
    render(<ProjectCard {...base} />);
    expect(screen.getByText("A")).toBeTruthy();
    expect(screen.getByText("C")).toBeTruthy();
    expect(screen.getByText(/^, D$/).className).toContain("sr-only");
    expect(screen.getByText("+1")).toBeTruthy();
  });

  it("[DSN-036] four tags or fewer than four: no count when all fit", () => {
    const { container } = render(<ProjectCard {...base} tags={["A", "B", "C"]} />);
    expect(container.querySelector("[data-slot=project-card-more]")).toBeNull();
  });

  it("[DSN-036] without an image the neutral dashed panel stays and no img is rendered", () => {
    const { container } = render(<ProjectCard {...base} />);
    expect(screen.queryByRole("img", { name: "Shot" })).toBeNull();
    expect(container.querySelector("[data-slot=screenshot]")?.className).toContain("border-dashed");
  });

  it("[DSN-036] hover swaps in the wave, ring border, shadow and filled arrow (CSS only)", () => {
    const { container } = render(<ProjectCard {...base} />);
    const root = container.firstElementChild as HTMLElement;
    expect(root.className).toContain("hover:border-ring");
    expect(root.className).toContain("hover:shadow-md");
    // The wave fades in through motion variants: it starts transparent inside its motion wrapper.
    const wave = container.querySelector("[data-slot=wave]")?.parentElement as HTMLElement;
    expect(Number(wave.style.opacity)).toBeLessThan(0.01);
    expect(container.querySelector("[data-slot=open]")?.className).toContain(
      "group-hover/card:bg-primary",
    );
  });

  it("[DSN-036] dimmed fades only the media panel to 45%", () => {
    const { container, rerender } = render(<ProjectCard {...base} />);
    expect(container.querySelector("[data-slot=media]")?.className).not.toContain("opacity-45");
    rerender(<ProjectCard {...base} dimmed />);
    expect(container.querySelector("[data-slot=media]")?.className).toContain("opacity-45");
    expect((container.firstElementChild as HTMLElement).className).not.toContain("opacity-45");
  });

  it("[DSN-038] with href the title is the link covering the card; the arrow and media title are decorative", () => {
    const { container } = render(<ProjectCard {...base} href="/projects/x" />);
    const link = screen.getByRole("link", { name: "Project" });
    expect(link.getAttribute("href")).toBe("/projects/x");
    expect(link.className).toContain("after:absolute");
    expect(container.querySelector("[data-slot=open]")?.getAttribute("aria-hidden")).toBe("true");
    expect(container.querySelector("[data-slot=media-title]")?.getAttribute("aria-hidden")).toBe(
      "true",
    );
  });

  it("[DSN-038] long title is one clipped line, the card shows a focus ring when its link is focused", () => {
    const { container } = render(<ProjectCard {...base} title={"x".repeat(200)} href="/p" />);
    expect(screen.getByRole("heading").className).toContain("truncate");
    expect((container.firstElementChild as HTMLElement).className).toContain(
      "has-[a:focus-visible]:ring-focus",
    );
  });

  it("[DSN-038] has no axe violations", async () => {
    const { container } = render(<ProjectCard {...base} image={image} href="/p" />);
    expect(await axe(container)).toHaveNoViolations();
  });

  it("[PRJ-062] an external card opens the live site in a new tab with an external-link label", () => {
    render(<ProjectCard {...base} href="https://skyvoya.example.com" external />);
    const link = screen.getByRole("link", { name: "Project" });
    // The hint is a description, not part of the name (the heading reads "Project" in heading navigation).
    expect(link).toHaveAccessibleDescription("Live site, opens in a new tab");
    expect(screen.getByRole("heading", { name: "Project" })).toBeInTheDocument();
    expect(link).toHaveAttribute("href", "https://skyvoya.example.com");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("[PRJ-062] a card without a link has no link and, with arrow off, no open arrow", () => {
    const { container } = render(<ProjectCard {...base} arrow={false} />);
    expect(screen.queryByRole("link")).toBeNull();
    expect(container.querySelector("[data-slot=open]")).toBeNull();
  });

  it("[PRJ-062] the summary keeps two lines with an ellipsis and the hidden stack items stay readable", () => {
    const { container } = render(<ProjectCard {...base} tags={["A", "B", "C", "D", "E"]} />);
    expect(container.querySelector("[data-slot=project-card-summary]")?.className).toContain(
      "line-clamp-2",
    );
    expect(screen.getByText("+2").textContent).toBe("+2, D, E");
  });

  it("[PRJ-063] active shows the Hover state without a pointer (focus inside the card)", () => {
    const { container } = render(<ProjectCard {...base} active />);
    const root = container.firstElementChild as HTMLElement;
    expect(root).toHaveAttribute("data-active", "true");
    expect(root.className).toContain("data-active:border-ring");
    expect(container.querySelector("[data-slot=open]")?.className).toContain(
      "group-data-active/card:bg-primary",
    );
  });

  it("[PRJ-062] the stack row never wraps; pills that do not fit fold into +N (one row, as the 768/390 frames)", () => {
    const { container } = render(<ProjectCard {...base} />);
    expect(container.querySelector("[data-slot=project-card-tags]")?.className).toContain(
      "flex-nowrap",
    );
    // Dashboards 90, Components 96, State Mgmt 84, "+N" 36, 6px gaps: 312px (390) fits two; 388px (1440) three.
    expect(fittingPills([90, 96, 84], 36, 4, 312)).toBe(2);
    expect(fittingPills([90, 96, 84], 36, 4, 388)).toBe(3);
    expect(fittingPills([90, 96, 84], 36, 3, 282)).toBe(3);
    expect(fittingPills([90, 96, 84], 36, 3, 281)).toBe(2);
    expect(fittingPills([300], 36, 4, 100)).toBe(1);
  });

  it("[PRJ-062] the stack row re-fits when an item's text changes with the same count (no stale widths)", () => {
    // 10px per character for every pill and probe; the row is 250px wide.
    const rect = vi
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: HTMLElement) {
        const text = this.dataset.text ?? this.textContent ?? "";
        return { width: text.length * 10 } as DOMRect;
      });
    const width = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(250);
    try {
      const tags = (text: string) => [text, text, text, "D"];
      const shown = (c: HTMLElement) => c.querySelectorAll('[data-slot="project-card-tag"]').length;
      const { container, rerender } = render(<ProjectCard {...base} tags={tags("abcd")} />);
      // 3 x 40 + 2 gaps + "+1" fits 250.
      expect(shown(container)).toBe(3);
      rerender(<ProjectCard {...base} tags={tags("abcdefghijkl")} />);
      // 120px items: only one fits next to "+3".
      expect(shown(container)).toBe(1);
      expect(container.querySelector('[data-slot="project-card-more"]')?.textContent).toMatch(
        /^\+3/,
      );
    } finally {
      rect.mockRestore();
      width.mockRestore();
    }
  });

  it("renders a selected SVG hover pattern or falls back to the default wave", () => {
    const { container, rerender } = render(<ProjectCard {...base} pattern="sunset" />);
    expect(container.querySelector("[data-slot=wave]")?.getAttribute("src")).toBe(
      "/design-system/project-patterns/sunset.svg",
    );
    rerender(<ProjectCard {...base} pattern={null} />);
    expect(container.querySelector("[data-slot=wave]")?.getAttribute("src")).toContain(
      "project-wave.jpg",
    );
  });
});
