import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { AdminSidebar } from "./admin-sidebar";

describe("AdminSidebar", () => {
  const props = {
    owner: { name: "Plinth", role: "Portfolio admin" },
    primaryItem: { label: "Overview", icon: "dashboard-square-01" as const, href: "/admin" },
    groups: [
      {
        label: "Content",
        items: [{ label: "Experience", icon: "briefcase-01" as const, href: "/admin/experience" }],
      },
      {
        label: "Site",
        items: [{ label: "Settings", icon: "settings-01" as const, href: "/admin/settings" }],
      },
    ],
    site: { domain: "example.test", href: "https://example.test" },
    activeHref: "/admin",
  };

  it("[ADM-011] renders account header, Admin nav landmark with group headings, site status and sign out", async () => {
    const user = userEvent.setup();
    const onSignOut = vi.fn();
    const { container } = render(<AdminSidebar {...props} onSignOut={onSignOut} />);

    expect(screen.getByRole("navigation", { name: "Admin" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Content", level: 2 })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Site", level: 2 })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Overview" })).toHaveAttribute("aria-current", "page");

    const siteLink = screen.getByRole("link", { name: /Site is live/i });
    expect(siteLink).toHaveAttribute("href", "https://example.test");
    expect(siteLink).toHaveAttribute("target", "_blank");
    expect(siteLink).toHaveAttribute("rel", "noopener noreferrer");

    await user.click(screen.getByRole("button", { name: "Sign out" }));
    expect(onSignOut).toHaveBeenCalledTimes(1);
    expect(await axe(container)).toHaveNoViolations();
  });
});

