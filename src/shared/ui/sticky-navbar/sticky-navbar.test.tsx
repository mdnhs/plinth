import { render, screen, within } from "@testing-library/react";
import { axe } from "vitest-axe";
import { describe, expect, it } from "vitest";
import { StickyNavbar } from "./index";

const sections = [
  { id: "experience", label: "Experience" },
  { id: "projects", label: "Projects" },
  { id: "github", label: "GitHub" },
];
const profile = {
  name: "Alex R.",
  avatar: { src: "/design-system/avatar-owner.png", width: 192, height: 192, alt: "" },
};
const contact = { href: "#contact", label: "Contact" };

describe("StickyNavbar", () => {
  it("[DSN-107] renders a Sections nav of in-page anchors; the active one has aria-current=location", () => {
    render(<StickyNavbar sections={sections} activeId="projects" />);
    const nav = screen.getByRole("navigation", { name: "Sections" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((a) => a.getAttribute("href"))).toEqual([
      "#experience",
      "#projects",
      "#github",
    ]);
    expect(links.map((a) => a.getAttribute("aria-current"))).toEqual([null, "location", null]);
    expect(links[1]!.querySelector("[data-indicator]")).not.toBeNull();
    expect(links[0]!.querySelector("[data-indicator]")).toBeNull();
  });

  it("[DSN-107] label renames the nav landmark (unique landmarks when a page has two bars)", () => {
    render(<StickyNavbar sections={sections} activeId="" label="Page sections" />);
    expect(screen.getByRole("navigation", { name: "Page sections" })).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Sections" })).toBeNull();
  });

  it("[DSN-105] no link is current when activeId matches no section", () => {
    render(<StickyNavbar sections={sections} activeId="" />);
    for (const a of screen.getAllByRole("link")) expect(a.hasAttribute("aria-current")).toBe(false);
  });

  it("[DSN-105] the progress line width is the progress in percent, clamped, and hidden from assistive tech", () => {
    const { container, rerender } = render(
      <StickyNavbar sections={sections} activeId="projects" progress={0.514} />,
    );
    const bar = () => container.querySelector<HTMLElement>('[data-slot="scroll-progress"]')!;
    expect(bar().style.width).toBe("51.4%");
    expect(bar().closest('[aria-hidden="true"]')).not.toBeNull();
    rerender(<StickyNavbar sections={sections} activeId="projects" progress={1.4} />);
    expect(bar().style.width).toBe("100%");
    rerender(<StickyNavbar sections={sections} activeId="projects" />);
    expect(bar().style.width).toBe("0%");
  });

  it("[DSN-105] shows the brand and the Contact button when given", () => {
    render(
      <StickyNavbar sections={sections} activeId="projects" profile={profile} contact={contact} />,
    );
    expect(screen.getByText("Alex R.")).toBeTruthy();
    const c = screen.getByRole("link", { name: "Contact" });
    expect(c.getAttribute("href")).toBe("#contact");
    expect(c.getAttribute("data-slot")).toBe("button");
    // The brand picture is decorative: the name is printed next to it.
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("[DSN-107] passes axe", async () => {
    const { container } = render(
      <StickyNavbar sections={sections} activeId="projects" profile={profile} contact={contact} />,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
