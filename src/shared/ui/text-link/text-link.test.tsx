import { render, screen } from "@testing-library/react";
import { axe } from "vitest-axe";
import { describe, expect, it } from "vitest";
import { TextLink } from "./text-link";

describe("TextLink", () => {
  it("[DSN-015] renders an internal link with a decorative arrow icon", () => {
    const { container } = render(<TextLink href="/projects">View details</TextLink>);
    const a = screen.getByRole("link", { name: "View details" });
    expect(a.getAttribute("href")).toBe("/projects");
    expect(a.hasAttribute("target")).toBe(false);
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("[DSN-015] external opens a new tab with noopener noreferrer", () => {
    render(
      <TextLink href="https://example.com" external>
        Site
      </TextLink>,
    );
    const a = screen.getByRole("link", { name: "Site" });
    expect(a.getAttribute("target")).toBe("_blank");
    expect(a.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("[DSN-015] hover turns brand-foreground, focus-visible uses the project ring", () => {
    render(<TextLink href="/a">A</TextLink>);
    const cls = screen.getByRole("link").className;
    expect(cls).toContain("hover:text-brand-foreground");
    expect(cls).toContain("focus-visible:ring-focus");
    expect(cls).toContain("text-label-strong");
  });

  it("[DSN-017] passes axe", async () => {
    const { container } = render(
      <p>
        <TextLink href="/a">A</TextLink>{" "}
        <TextLink href="https://x.dev" external>
          B
        </TextLink>
      </p>,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
