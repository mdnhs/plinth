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

  it("[BLG-062] the stacked (390) variant clamps title and excerpt to two lines, the arrow centred right", () => {
    render(<BlogPostRow {...base} excerpt="Excerpt" variant="stacked" />);
    const link = screen.getByRole("link");
    expect(link.dataset.variant).toBe("stacked");
    const title = screen.getByRole("heading");
    const excerpt = screen.getByText("Excerpt");
    for (const el of [title, excerpt]) {
      expect(el.className).toContain("line-clamp-2");
      expect(el.className).not.toContain("truncate");
    }
  });

  it("[BLG-086] the title heading level follows the page outline (h3 by default, h2 when asked)", () => {
    const { rerender } = render(<BlogPostRow {...base} />);
    expect(screen.getByRole("heading", { level: 3, name: "Post title" })).toBeTruthy();
    rerender(<BlogPostRow {...base} headingLevel={2} />);
    expect(screen.getByRole("heading", { level: 2, name: "Post title" })).toBeTruthy();
  });

  it("[BLG-062] the stacked row has no hover thumbnail and reserves no space for one", () => {
    const { container } = render(
      <BlogPostRow {...base} excerpt="Excerpt" thumbnail={thumbnail} variant="stacked" />,
    );
    expect(container.querySelector("[data-slot=thumbnail]")).toBeNull();
    expect(container.innerHTML).not.toContain("pr-[228px]");
  });

  it("[BLG-062] the responsive row is stacked below 768 and one line each from 768, its preview only from 768", () => {
    const { container } = render(
      <BlogPostRow {...base} excerpt="Excerpt" thumbnail={thumbnail} variant="responsive" />,
    );
    expect(screen.getByRole("link").dataset.variant).toBe("responsive");
    for (const el of [screen.getByRole("heading"), screen.getByText("Excerpt")]) {
      expect(el.className).toContain("max-md:line-clamp-2");
      expect(el.className).toContain("md:truncate");
    }
    const thumb = container.querySelector("[data-slot=thumbnail]") as HTMLElement;
    expect(thumb.className).toContain("max-md:hidden");
    expect(container.innerHTML).toContain("md:group-hover/row:pr-[228px]");
  });

  it("[BLG-062] the row link's name starts with the title (source order), the meta drawn above it", () => {
    render(<BlogPostRow {...base} excerpt="Excerpt" />);
    const link = screen.getByRole("link", { name: /^Post title/ });
    expect(link.textContent!.startsWith("Post title")).toBe(true);
    expect(
      screen.getByText("Nov 12, 2026  ·  6 min read", { normalizer: (t) => t }).className,
    ).toContain("order-first");
  });
});
