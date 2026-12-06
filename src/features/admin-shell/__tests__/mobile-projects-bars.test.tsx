import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  hidesMobileTabBar,
  mobileBackHrefForPath,
  mobileTitleForPath,
  mobileTrailingForPath,
} from "../lib/admin-nav";
import { useMobileAppBar } from "../store/mobile-app-bar";

let pathname = "/admin/projects";
vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

const { AdminShellMobileHeader, AdminShellMobileTabBar } =
  await import("../components/admin-shell-chrome");

const ID = "00000000-0000-4000-8000-000000000001";

function header() {
  return render(
    <AdminShellMobileHeader
      ownerName="Alex Rivera"
      siteDomain="alexrivera.dev"
      siteUrl="https://alexrivera.dev"
    />,
  );
}

describe("mobile app bar and tab bar for Projects (109:5057; editor in the 109:4940 look, OD-144)", () => {
  beforeEach(() => useMobileAppBar.getState().clearTrailing());
  afterEach(() => useMobileAppBar.getState().clearTrailing());

  it("[PRJ-050] the list bar is titled Projects, goes back to Content and adds a project with +", () => {
    expect(mobileTitleForPath("/admin/projects")).toBe("Projects");
    expect(mobileBackHrefForPath("/admin/projects")).toBe("/admin/content");
    expect(mobileTrailingForPath("/admin/projects")).toEqual({
      label: "Add project",
      icon: "plus-sign",
      href: "/admin/projects/new",
    });
    expect(hidesMobileTabBar("/admin/projects")).toBe(false);
    pathname = "/admin/projects";
    header();
    expect(screen.getByRole("link", { name: "Add project" })).toHaveAttribute(
      "href",
      "/admin/projects/new",
    );
    expect(screen.getByRole("link", { name: "Back" })).toHaveAttribute("href", "/admin/content");
  });

  it("[PRJ-052] the edit bar is titled Edit project, goes back to the list and hides the tab bar", () => {
    expect(mobileTitleForPath(`/admin/projects/${ID}`)).toBe("Edit project");
    expect(mobileTitleForPath("/admin/projects/new")).toBe("New project");
    expect(mobileBackHrefForPath(`/admin/projects/${ID}`)).toBe("/admin/projects");
    expect(hidesMobileTabBar(`/admin/projects/${ID}`)).toBe(true);
    expect(hidesMobileTabBar("/admin/projects/new")).toBe(true);
    pathname = `/admin/projects/${ID}`;
    const { container } = render(<AdminShellMobileTabBar />);
    expect(container).toBeEmptyDOMElement();
  });

  it("[PRJ-052] the eye button is disabled until the editor reports a live project, then opens it in a new tab", () => {
    pathname = `/admin/projects/${ID}`;
    header();
    expect(screen.getByRole("button", { name: "View on site" })).toBeDisabled();
    act(() =>
      useMobileAppBar.getState().setTrailing(`/admin/projects/${ID}`, {
        href: "/projects/skyvoya",
        disabled: false,
        external: true,
      }),
    );
    const link = screen.getByRole("link", { name: "View on site" });
    expect(link).toHaveAttribute("href", "/projects/skyvoya");
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("[PRJ-052] the editor's eye never shows on the list: the override is keyed by the editor's pathname", () => {
    act(() =>
      useMobileAppBar.getState().setTrailing(`/admin/projects/${ID}`, {
        href: "/projects/skyvoya",
        disabled: false,
        external: true,
      }),
    );
    pathname = "/admin/projects";
    header();
    expect(screen.getByRole("link", { name: "Add project" })).not.toHaveAttribute("target");
    expect(screen.queryByRole("link", { name: "View on site" })).toBeNull();
  });
});
