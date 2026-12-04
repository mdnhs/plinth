import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { HeroEmptyState } from "../components/hero-empty-state";

describe("HeroEmptyState", () => {
  it("[PRO-041] shows the site title (and description) only: no identity, links or buttons", () => {
    const { container } = render(<HeroEmptyState siteTitle="My Site" description="About it" />);
    expect(screen.getByRole("heading", { level: 1, name: "My Site" })).toBeInTheDocument();
    expect(screen.getByText("About it")).toBeInTheDocument();
    expect(container.querySelectorAll("a, button, img")).toHaveLength(0);
  });

  it("[PRO-041] omits the description when the site has none", () => {
    const { container } = render(<HeroEmptyState siteTitle="My Site" />);
    expect(container.querySelectorAll("p")).toHaveLength(0);
  });
});
