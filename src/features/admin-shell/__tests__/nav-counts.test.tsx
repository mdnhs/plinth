import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { AdminContentList } from "../components/admin-content-list";
import { AdminShellMobileTabBar, AdminShellSidebar } from "../components/admin-shell-chrome";
import { ADMIN_CONTENT_ROUTES } from "../lib/admin-nav";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
  useRouter: () => ({ push: vi.fn() }),
}));

const COUNTS = { "/admin/experience": { count: 3, summary: "3 roles · 1 current" } };

describe("admin nav counts", () => {
  it("[EXP-078] the sidebar shows the Experience role count and no count for slices without one", () => {
    render(
      <AdminShellSidebar
        ownerName="Plinth"
        siteDomain="example.test"
        siteUrl="https://example.test"
        navCounts={COUNTS}
      />,
    );
    const nav = screen.getByRole("navigation", { name: "Admin" });
    expect(within(nav).getByRole("link", { name: "Experience, 3" })).toBeTruthy();
    expect(within(nav).getByRole("link", { name: "Projects" })).toBeTruthy();
  });

  it("[EXP-078] the mobile Content list shows the Experience count pill and summary line", async () => {
    const { container } = render(
      <AdminContentList routes={ADMIN_CONTENT_ROUTES} counts={COUNTS} />,
    );
    const row = screen.getByRole("link", { name: /Experience/ });
    expect(within(row).getByText("3 roles · 1 current")).toBeTruthy();
    const pill = row.querySelector('[data-slot="content-count"]');
    expect(pill?.textContent).toBe("3");
    expect(pill?.className).toContain("rounded-full");
    expect(pill?.className).toContain("bg-muted");
    const projects = screen.getByRole("link", { name: "Projects" });
    expect(projects.querySelector('[data-slot="content-count"]')).toBeNull();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("[MSG-059] an unread-variant count renders the drawn unread badge in the sidebar and the Inbox tab, and nothing at zero", () => {
    const unread = { "/admin/messages": { count: 2, variant: "unread" as const } };
    const { unmount } = render(
      <>
        <AdminShellSidebar
          ownerName="Plinth"
          siteDomain="example.test"
          siteUrl="https://example.test"
          navCounts={unread}
        />
        <AdminShellMobileTabBar navCounts={unread} />
      </>,
    );
    const nav = screen.getByRole("navigation", { name: "Admin" });
    const messages = within(nav).getByRole("link", { name: "Messages, 2 unread" });
    const badge = messages.querySelector('[data-slot="nav-unread"]');
    expect(badge?.className).toContain("bg-success-strong");
    expect(badge?.className).toContain("rounded-full");
    expect(messages.querySelector('[data-slot="nav-count"]')).toBeNull();
    const tabs = screen.getByRole("navigation", { name: "Mobile admin" });
    const inbox = within(tabs).getByRole("link", { name: "Inbox, 2 unread" });
    expect(inbox.querySelector('[data-slot="mobile-tab-unread"]')?.textContent).toContain("2");
    unmount();

    const zero = { "/admin/messages": { count: 0, variant: "unread" as const } };
    render(
      <>
        <AdminShellSidebar
          ownerName="Plinth"
          siteDomain="example.test"
          siteUrl="https://example.test"
          navCounts={zero}
        />
        <AdminShellMobileTabBar navCounts={zero} />
      </>,
    );
    const quiet = within(screen.getByRole("navigation", { name: "Admin" })).getByRole("link", {
      name: "Messages",
    });
    expect(quiet.querySelector('[data-slot="nav-unread"]')).toBeNull();
    expect(quiet.querySelector('[data-slot="nav-count"]')).toBeNull();
    const quietTabs = screen.getByRole("navigation", { name: "Mobile admin" });
    expect(within(quietTabs).getByRole("link", { name: "Inbox" })).toBeTruthy();
    expect(quietTabs.querySelector('[data-slot="mobile-tab-unread"]')).toBeNull();
  });
});
