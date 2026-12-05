import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { AdminSidebar } from "@/shared/ui/admin/sidebar";
import { TooltipProvider } from "@/shared/ui/tooltip";
import { AdminShellSidebar, AdminShellTopbar } from "../components/admin-shell-chrome";
import { AdminSidebarStateProvider } from "../components/admin-sidebar-state";
import {
  ADMIN_SIDEBAR_COOKIE,
  parseSidebarCollapsed,
  sidebarCookieString,
} from "../lib/sidebar-state";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/experience",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

function clearCookie() {
  document.cookie = `${ADMIN_SIDEBAR_COOKIE}=; path=/admin; max-age=0`;
  document.cookie = `${ADMIN_SIDEBAR_COOKIE}=; max-age=0`;
}

afterEach(clearCookie);

function Shell({ initialCollapsed = false }: { initialCollapsed?: boolean }) {
  return (
    <TooltipProvider>
      <AdminSidebarStateProvider initialCollapsed={initialCollapsed}>
        <aside aria-label="Sidebar">
          <AdminShellSidebar
            ownerName="Alex Rivera"
            siteDomain="example.test"
            siteUrl="https://example.test"
            navCounts={{ "/admin/experience": { count: 3 } }}
          />
        </aside>
        <AdminShellTopbar siteUrl="https://example.test" />
      </AdminSidebarStateProvider>
    </TooltipProvider>
  );
}

describe("sidebar collapse state", () => {
  it("[ADM-019] parses only `collapsed` from the cookie and writes an /admin-scoped, lax, one-year cookie", () => {
    expect(parseSidebarCollapsed("collapsed")).toBe(true);
    expect(parseSidebarCollapsed("expanded")).toBe(false);
    expect(parseSidebarCollapsed(undefined)).toBe(false);
    expect(parseSidebarCollapsed("COLLAPSED")).toBe(false);
    expect(parseSidebarCollapsed("collapsed; x=1")).toBe(false);

    expect(sidebarCookieString(true, false)).toBe(
      "plinth-admin-sidebar=collapsed; path=/admin; max-age=31536000; samesite=lax",
    );
    expect(sidebarCookieString(false, true)).toBe(
      "plinth-admin-sidebar=expanded; path=/admin; max-age=31536000; samesite=lax; secure",
    );
  });

  it("[ADM-018] [ADM-019] the hamburger toggles the rail, flips its label and aria-expanded, and stores the choice", async () => {
    const user = userEvent.setup();
    const cookieWrites: string[] = [];
    const desc = Object.getOwnPropertyDescriptor(Document.prototype, "cookie")!;
    const spy = vi.spyOn(document, "cookie", "set").mockImplementation((value: string) => {
      cookieWrites.push(value);
      desc.set!.call(document, value);
    });

    render(<Shell />);
    const sidebar = document.querySelector<HTMLElement>('[data-slot="admin-sidebar"]')!;
    const toggle = screen.getByRole("button", { name: "Collapse sidebar" });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle).toHaveAttribute("aria-controls", sidebar.id);
    expect(sidebar.id).toBe("admin-sidebar");
    expect(sidebar).toHaveAttribute("data-state", "expanded");
    expect(sidebar.className).toContain("w-[256px]");
    // Borderless ghost button (owner ruling): no border, transparent fill, hover surface only, 44x44.
    expect(toggle.className).toContain("border-0");
    expect(toggle.className).toContain("bg-transparent");
    expect(toggle.className).toContain("size-11");
    expect(toggle.className).not.toMatch(/(^|\s)border-input(\s|$)/);
    expect(getComputedStyle(toggle).borderTopWidth).toMatch(/^0(px)?$/);
    // The toggle is the first control of the topbar, before the breadcrumb.
    const banner = screen.getByRole("banner");
    expect(banner.firstElementChild).toBe(toggle);

    await user.click(toggle);
    expect(sidebar).toHaveAttribute("data-state", "collapsed");
    expect(sidebar.className).toContain("w-space-16");
    expect(sidebar.className).not.toContain("w-[256px]");
    const expandToggle = screen.getByRole("button", { name: "Expand sidebar" });
    expect(expandToggle).toBe(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(cookieWrites.at(-1)).toMatch(/^plinth-admin-sidebar=collapsed; path=\/admin;/);

    await user.click(toggle);
    expect(sidebar).toHaveAttribute("data-state", "expanded");
    expect(toggle).toHaveAccessibleName("Collapse sidebar");
    expect(cookieWrites.at(-1)).toMatch(/^plinth-admin-sidebar=expanded; path=\/admin;/);
    spy.mockRestore();
  });

  it("[ADM-018] the server-read initial state renders collapsed on the first paint", () => {
    render(<Shell initialCollapsed />);
    const sidebar = document.querySelector('[data-slot="admin-sidebar"]')!;
    expect(sidebar).toHaveAttribute("data-state", "collapsed");
    expect(screen.getByRole("button", { name: "Expand sidebar" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("[ADM-018] [ADM-071] collapsed rail keeps names, headings, counts and active state for screen readers, shows tooltips, and stays axe clean", async () => {
    const { container } = render(<Shell initialCollapsed />);
    const nav = screen.getByRole("navigation", { name: "Admin" });

    // Accessible names, group headings and counts survive (visually hidden).
    const experience = within(nav).getByRole("link", { name: "Experience, 3" });
    expect(experience).toHaveAttribute("aria-current", "page");
    expect(experience.querySelector('[data-slot="nav-active-bar"]')).not.toBeNull();
    expect(within(nav).getByRole("heading", { name: "Content", level: 2 }).className).toBe(
      "sr-only",
    );
    expect(experience.querySelector('[data-slot="nav-label"]')!.className).toBe("sr-only");
    expect(experience.querySelector('[data-slot="nav-count"]')!.className).toBe("sr-only");

    // Avatar stays visible; sign-out and the live site link stay reachable.
    expect(
      document.querySelector('[data-slot="admin-sidebar-account"] [data-slot="avatar"]'),
    ).not.toBeNull();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Site is live/ })).toHaveAttribute(
      "href",
      "https://example.test",
    );

    // Tooltip names the item on keyboard focus, on the right.
    experience.focus();
    const tip = await screen.findByRole("tooltip");
    expect(tip).toHaveTextContent("Experience");
    expect(document.querySelector('[data-slot="tooltip-content"]')).toHaveAttribute(
      "data-side",
      "right",
    );

    expect(await axe(container)).toHaveNoViolations();
  });

  it("[ADM-018] AdminSidebar without `collapsed` renders the Figma sidebar unchanged (no rail classes)", () => {
    render(
      <AdminSidebar
        owner={{ name: "Plinth" }}
        primaryItem={{ label: "Overview", icon: "dashboard-square-01", href: "/admin" }}
        groups={[]}
        site={{ domain: "example.test", href: "https://example.test" }}
        activeHref="/admin"
      />,
    );
    const sidebar = document.querySelector('[data-slot="admin-sidebar"]')!;
    expect(sidebar).toHaveAttribute("data-state", "expanded");
    expect(screen.getByRole("link", { name: "Overview" }).className).toContain("pl-space-2-5");
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
});
