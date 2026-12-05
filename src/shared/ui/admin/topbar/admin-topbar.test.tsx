import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { axe } from "vitest-axe";
import { AdminTopbar } from "./admin-topbar";

describe("AdminTopbar", () => {
  it("[ADM-014] renders breadcrumb, the search slot and View site external link", async () => {
    const { container } = render(
      <AdminTopbar
        section="Admin"
        page="Overview"
        siteUrl="https://example.test"
        search={<input aria-label="Search slot" />}
      />,
    );
    expect(screen.getByRole("banner")).toBeInTheDocument();
    expect(screen.getByText("Admin")).toBeInTheDocument();
    expect(screen.getByText("Overview")).toBeInTheDocument();

    const slot = container.querySelector('[data-slot="admin-topbar-search"]');
    expect(slot).toHaveClass("w-[300px]");
    expect(slot).toContainElement(screen.getByRole("textbox", { name: "Search slot" }));

    const viewSite = screen.getByRole("link", { name: /View site/i });
    expect(viewSite).toHaveAttribute("href", "https://example.test");
    expect(viewSite).toHaveAttribute("target", "_blank");
    expect(viewSite).toHaveAttribute("rel", "noopener noreferrer");
    expect(await axe(container)).toHaveNoViolations();
  });
});
