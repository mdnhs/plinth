import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "vitest-axe";
import { describe, expect, it, vi } from "vitest";
import { ExperienceCard } from "./experience-card";

const props = {
  company: "Acme",
  role: "Software Engineer",
  period: "2026 – Present  ·  Lisbon, Portugal",
  summary: "Built things.",
  onOpenChange: () => {},
};

describe("ExperienceCard", () => {
  it("[DSN-033] shows role, company, period and summary; Present is highlighted", () => {
    render(<ExperienceCard {...props} open={false} />);
    expect(screen.getByText("Software Engineer")).toBeTruthy();
    expect(screen.getByText("Acme")).toBeTruthy();
    expect(screen.getByText("Present").className).toContain("text-brand-foreground");
    expect(screen.getByText("Built things.")).toBeTruthy();
  });

  it("[DSN-033] Closed shows the header only; Open adds the separator, details and link", () => {
    const { rerender } = render(
      <ExperienceCard {...props} open={false} detailsHref="/work/acme">
        <p>Rich text content</p>
      </ExperienceCard>,
    );
    expect(screen.queryByText("Rich text content")).toBeNull();
    expect(screen.queryByRole("link", { name: /View Details/ })).toBeNull();
    rerender(
      <ExperienceCard {...props} open detailsHref="/work/acme">
        <p>Rich text content</p>
      </ExperienceCard>,
    );
    expect(screen.getByText("Rich text content")).toBeTruthy();
    expect(screen.getByRole("link", { name: "View Details" }).getAttribute("href")).toBe(
      "/work/acme",
    );
  });

  it("[DSN-035] the toggle is a button with aria-expanded that controls the details", () => {
    const { rerender } = render(<ExperienceCard {...props} open={false} />);
    const button = screen.getByRole("button");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(button.getAttribute("aria-label")).toContain("Software Engineer");
    rerender(<ExperienceCard {...props} open />);
    expect(screen.getByRole("button").getAttribute("aria-expanded")).toBe("true");
  });

  it("[DSN-035] click, Enter and Space ask to toggle", async () => {
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    render(<ExperienceCard {...props} open={false} onOpenChange={onOpenChange} />);
    const button = screen.getByRole("button");
    await user.click(button);
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
    button.focus();
    await user.keyboard("{Enter}");
    expect(onOpenChange).toHaveBeenCalledTimes(2);
    await user.keyboard(" ");
    expect(onOpenChange).toHaveBeenCalledTimes(3);
  });

  it("[DSN-034] Open toggle is accent filled, Closed is background; both have a focus ring", () => {
    const { rerender } = render(<ExperienceCard {...props} open={false} />);
    expect(screen.getByRole("button").className).toContain("bg-background");
    expect(screen.getByRole("button").className).toContain("focus-visible:ring-focus");
    rerender(<ExperienceCard {...props} open />);
    expect(screen.getByRole("button").className).toContain("bg-accent");
  });

  it("[DSN-035] has no axe violations closed and open", async () => {
    const { container, rerender } = render(<ExperienceCard {...props} open={false} />);
    expect(await axe(container)).toHaveNoViolations();
    rerender(
      <ExperienceCard {...props} open detailsHref="/x">
        <p>Details</p>
      </ExperienceCard>,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
