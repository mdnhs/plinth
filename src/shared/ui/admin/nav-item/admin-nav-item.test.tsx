import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { axe } from "vitest-axe";
import { AdminNavItem } from "./admin-nav-item";

describe("AdminNavItem", () => {
  it("[ADM-013] renders link with aria-current=page and active bar when active", () => {
    const { container } = render(
      <AdminNavItem label="Overview" icon="dashboard-square-01" href="/admin" active />,
    );
    const link = screen.getByRole("link", { name: "Overview" });
    expect(link).toHaveAttribute("aria-current", "page");
    expect(container.querySelector('[data-slot="nav-active-bar"]')).toBeInTheDocument();
  });

  it("[ADM-013] exposes accessible names for count and unread badges", () => {
    render(
      <>
        <AdminNavItem label="Experience" icon="briefcase-01" href="/admin/experience" count={3} />
        <AdminNavItem label="Messages" icon="inbox" href="/admin/messages" unread={2} />
      </>,
    );
    expect(screen.getByRole("link", { name: "Experience, 3" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Messages, 2 unread" })).toBeInTheDocument();
  });

  it("[ADM-012] disabled items are non-focusable aria-disabled spans; axe clean", async () => {
    const { container } = render(
      <nav aria-label="Test">
        <AdminNavItem label="Overview" icon="dashboard-square-01" href="/admin" active />
        <AdminNavItem label="Blog" icon="note-edit" href="/admin/blog" disabled />
      </nav>,
    );
    expect(screen.queryByRole("link", { name: "Blog" })).not.toBeInTheDocument();
    expect(container.querySelector('[aria-disabled="true"]')).toHaveTextContent("Blog");
    expect(await axe(container)).toHaveNoViolations();
  });
});

