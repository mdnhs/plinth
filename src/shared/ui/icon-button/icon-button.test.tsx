import { render, screen } from "@testing-library/react";
import { axe } from "vitest-axe";
import { describe, expect, it } from "vitest";
import { IconButton } from "./icon-button";

describe("IconButton", () => {
  it("[DSN-029] the label is the accessible name and the icon is decorative", () => {
    const { container } = render(<IconButton icon="arrow-right-02" label="Next" size="lg" />);
    expect(screen.getByRole("button", { name: "Next" }).getAttribute("type")).toBe("button");
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it.each([
    ["lg", "size-11", "22"],
    ["md", "size-10", "20"],
    ["sm", "size-8", "16"],
  ] as const)("[DSN-027] size %s is %s with a %spx icon", (size, cls, px) => {
    const { container } = render(<IconButton icon="arrow-right-02" label="Go" size={size} />);
    expect(screen.getByRole("button").className).toContain(cls);
    expect(container.querySelector("svg")?.getAttribute("width")).toBe(px);
  });

  it("[DSN-029] hover, pressed and focus-visible follow Figma", () => {
    render(<IconButton icon="arrow-right-02" label="Go" size="md" />);
    const cls = screen.getByRole("button").className;
    expect(cls).toContain("hover:bg-accent");
    expect(cls).toContain("active:bg-border");
    expect(cls).toContain("focus-visible:ring-focus");
  });

  it("[DSN-029] passes axe", async () => {
    const { container } = render(<IconButton icon="copy-01" label="Copy" size="sm" />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
