import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { AdminTopbar } from "./admin-topbar";

describe("AdminTopbar", () => {
  it("[ADM-014] renders breadcrumb, search field with ⌘K shortcut and View site external link", async () => {
    const user = userEvent.setup();
    const onSearchChange = vi.fn();
    const { container } = render(
      <AdminTopbar
        section="Admin"
        page="Overview"
        siteUrl="https://example.test"
        searchValue=""
        onSearchChange={onSearchChange}
      />,
    );
    expect(screen.getByRole("banner")).toBeInTheDocument();
    expect(screen.getByText("Admin")).toBeInTheDocument();
    expect(screen.getByText("Overview")).toBeInTheDocument();
    expect(screen.getByText("⌘K")).toBeInTheDocument();

    const search = screen.getByPlaceholderText("Search or jump to…");
    await user.type(search, "seo");
    expect(onSearchChange).toHaveBeenCalled();

    const viewSite = screen.getByRole("link", { name: /View site/i });
    expect(viewSite).toHaveAttribute("href", "https://example.test");
    expect(viewSite).toHaveAttribute("target", "_blank");
    expect(viewSite).toHaveAttribute("rel", "noopener noreferrer");
    expect(await axe(container)).toHaveNoViolations();
  });
});

