import { render, screen } from "@testing-library/react";
import { axe } from "vitest-axe";
import { describe, expect, it } from "vitest";
import { NavLink } from "./nav-link";

describe("NavLink", () => {
  it("[DSN-012] renders an internal link with the label and href", () => {
    render(<NavLink href="/about">About</NavLink>);
    const a = screen.getByRole("link", { name: "About" });
    expect(a.getAttribute("href")).toBe("/about");
    expect(a.hasAttribute("aria-current")).toBe(false);
  });

  it("[DSN-012] active sets aria-current=page, the strong style and the brand indicator", () => {
    render(
      <NavLink href="/about" active>
        About
      </NavLink>,
    );
    const a = screen.getByRole("link", { name: "About" });
    expect(a.getAttribute("aria-current")).toBe("page");
    expect(a.className).toContain("text-label-strong");
    expect(a.className).toContain("text-brand-foreground");
    expect(a.querySelector("[data-indicator]")?.className).toContain("bg-brand");
  });

  it("[DSN-012] inactive has hover and focus-visible rules from Figma", () => {
    render(<NavLink href="/a">A</NavLink>);
    const cls = screen.getByRole("link").className;
    expect(cls).toContain("hover:text-foreground");
    expect(cls).toContain("focus-visible:ring-focus");
    expect(cls).toContain("text-muted-foreground");
    expect(cls).toContain("text-label-small");
  });

  it('[DSN-107] current="location" marks an in-page section link; bar layout fills the bar height', () => {
    render(
      <NavLink href="#projects" active current="location" layout="bar">
        Projects
      </NavLink>,
    );
    const a = screen.getByRole("link", { name: "Projects" });
    expect(a.getAttribute("aria-current")).toBe("location");
    expect(a.className).toMatch(/\bh-full\b/);
    expect(a.className).toMatch(/\bitems-center\b/);
    expect(a.className).not.toContain("py-[13px]");
    expect(a.getAttribute("data-slot")).toBe("nav-link");
  });

  it("[DSN-014] passes axe, inactive and active", async () => {
    const { container } = render(
      <nav aria-label="Main">
        <NavLink href="/a">A</NavLink>
        <NavLink href="/b" active>
          B
        </NavLink>
      </nav>,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
