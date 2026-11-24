import { render, screen } from "@testing-library/react";
import { axe } from "vitest-axe";
import { describe, expect, it } from "vitest";
import { ProjectCard } from "./project-card";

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
    render(<ProjectCard {...base} tags={["A", "B", "C"]} />);
    expect(screen.queryByText(/^\+/)).toBeNull();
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
    expect(container.querySelector("[data-slot=wave]")?.className).toContain(
      "group-hover/card:opacity-100",
    );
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
});
