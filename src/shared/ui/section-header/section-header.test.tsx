import { render, screen } from "@testing-library/react";
import { axe } from "vitest-axe";
import { describe, expect, it } from "vitest";
import { SectionHeader } from "./section-header";

describe("SectionHeader", () => {
  it("[DSN-018] renders title as a heading, the eyebrow and the description", () => {
    render(<SectionHeader eyebrow="@nazmul" title="Projects" description="Selected work." />);
    expect(screen.getByRole("heading", { level: 2, name: "Projects" })).toBeTruthy();
    expect(screen.getByText("@nazmul")).toBeTruthy();
    expect(screen.getByText("Selected work.")).toBeTruthy();
  });

  it("[DSN-018] omits the description paragraph when not given", () => {
    const { container } = render(<SectionHeader eyebrow="e" title="T" />);
    expect(container.querySelectorAll("p")).toHaveLength(1);
  });

  it("[DSN-018] uses the Figma text styles and colours", () => {
    render(<SectionHeader eyebrow="e" title="T" description="d" />);
    expect(screen.getByRole("heading").className).toContain("text-heading-h2");
    expect(screen.getByText("e").className).toContain("text-muted-foreground");
    expect(screen.getByText("d").className).toContain("text-foreground-secondary");
  });

  it("[DSN-020] passes axe", async () => {
    const { container } = render(<SectionHeader eyebrow="e" title="T" description="d" />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
