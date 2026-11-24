import { render, screen } from "@testing-library/react";
import { axe } from "vitest-axe";
import { describe, expect, it } from "vitest";
import { SectionHeader } from "./section-header";

describe("SectionHeader", () => {
  it("[DSN-018] renders title as a heading, the suffix and the subtitle", () => {
    render(<SectionHeader title="Projects" suffix="@nazmul" subtitle="Selected work." />);
    expect(screen.getByRole("heading", { level: 2, name: "Projects" })).toBeTruthy();
    expect(screen.getByText("@nazmul")).toBeTruthy();
    expect(screen.getByText("Selected work.")).toBeTruthy();
  });

  it("[DSN-018] renders no element for an omitted suffix or subtitle", () => {
    const { container } = render(<SectionHeader title="T" />);
    expect(container.querySelectorAll("p")).toHaveLength(0);
    expect(container.querySelectorAll("a")).toHaveLength(0);
  });

  it("[DSN-018] uses the Figma text styles and colours", () => {
    render(<SectionHeader title="T" suffix="e" subtitle="d" />);
    expect(screen.getByRole("heading").className).toContain("text-heading-h2");
    expect(screen.getByText("e").className).toContain("text-muted-foreground");
    expect(screen.getByText("d").className).toContain("text-foreground-secondary");
  });

  it("[DSN-018] renders the action as a text link with its label and href", () => {
    render(<SectionHeader title="T" action={{ label: "View all", href: "/projects" }} />);
    const a = screen.getByRole("link", { name: "View all" });
    expect(a.getAttribute("href")).toBe("/projects");
    expect(a.querySelector("svg")).not.toBeNull();
  });

  it("[DSN-020] passes axe, with and without suffix, subtitle and action", async () => {
    const { container } = render(
      <>
        <SectionHeader title="T" />
        <SectionHeader title="U" suffix="e" subtitle="d" action={{ label: "All", href: "/a" }} />
      </>,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
