import { render, screen } from "@testing-library/react";
import { axe } from "vitest-axe";
import { describe, expect, it } from "vitest";
import { BlogPostRow } from "./blog-post-row";

const base = { title: "Post title", date: "Nov 12, 2026", readTime: "6 min read", href: "/blog/p" };
const thumbnail = { src: "/design-system/blog-thumbnail.png", width: 1536, height: 1024, alt: "" };

describe("BlogPostRow", () => {
  it("[DSN-039] is one link to the post with meta, title and excerpt", () => {
    render(<BlogPostRow {...base} excerpt="Excerpt" />);
    const a = screen.getByRole("link");
    expect(a.getAttribute("href")).toBe("/blog/p");
    expect(a.textContent).toContain("Nov 12, 2026");
    expect(a.textContent).toContain("6 min read");
    expect(a.textContent).toContain("Excerpt");
    expect(screen.getByRole("heading", { name: "Post title" })).toBeTruthy();
  });

  it("[DSN-039] title and excerpt clamp to one line", () => {
    render(<BlogPostRow {...base} excerpt="Excerpt" />);
    expect(screen.getByRole("heading").className).toContain("truncate");
    expect(screen.getByText("Excerpt").className).toContain("truncate");
  });

  it("[DSN-040] hover paints muted, underlines the title and lifts the thumbnail", () => {
    const { container } = render(<BlogPostRow {...base} thumbnail={thumbnail} />);
    const a = screen.getByRole("link");
    expect(a.className).toContain("hover:bg-muted");
    expect(screen.getByRole("heading").className).toContain("group-hover/row:underline");
    const thumb = container.querySelector("[data-slot=thumbnail]") as HTMLElement;
    expect(thumb.className).toContain("opacity-0");
    expect(thumb.className).toContain("group-hover/row:opacity-100");
    expect(thumb.className).toContain("group-hover/row:rotate-3");
  });

  it("[DSN-040] the thumbnail is optional and decorative, and touch devices get no preview", () => {
    const { container, rerender } = render(<BlogPostRow {...base} />);
    expect(container.querySelector("[data-slot=thumbnail]")).toBeNull();
    rerender(<BlogPostRow {...base} thumbnail={thumbnail} />);
    const thumb = container.querySelector("[data-slot=thumbnail]") as HTMLElement;
    expect(thumb.getAttribute("aria-hidden")).toBe("true");
    expect(thumb.className).toContain("[@media(hover:none)]:hidden");
  });

  it("[DSN-041] has a focus ring, a decorative arrow and no axe violations", async () => {
    const { container } = render(<BlogPostRow {...base} excerpt="E" thumbnail={thumbnail} />);
    expect(screen.getByRole("link").className).toContain("focus-visible:ring-focus");
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    expect(await axe(container)).toHaveNoViolations();
  });
});
