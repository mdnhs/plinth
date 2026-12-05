import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  hidesMobileTabBar,
  mobileBackHrefForPath,
  mobileTitleForPath,
  mobileTrailingForPath,
} from "../lib/admin-nav";
import { useMobileAppBar } from "../store/mobile-app-bar";

let pathname = "/admin/experience";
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

describe("mobile app bar and tab bar for Experience (108:5117, 109:4940)", () => {
  beforeEach(() => useMobileAppBar.getState().clearTrailing());
  afterEach(() => useMobileAppBar.getState().clearTrailing());

  it("[EXP-050] the list bar is titled Experience, goes back to Content and adds a role with +", () => {
    expect(mobileTitleForPath("/admin/experience")).toBe("Experience");
    expect(mobileBackHrefForPath("/admin/experience")).toBe("/admin/content");
    expect(mobileTrailingForPath("/admin/experience")).toEqual({
      label: "Add experience",
      icon: "plus-sign",
      href: "/admin/experience/new",
    });
    expect(hidesMobileTabBar("/admin/experience")).toBe(false);
    pathname = "/admin/experience";
    header();
    expect(screen.getByRole("link", { name: "Add experience" })).toHaveAttribute(
      "href",
      "/admin/experience/new",
    );
    expect(screen.getByRole("link", { name: "Back" })).toHaveAttribute("href", "/admin/content");
  });

  it("[EXP-052] the edit bar is titled Edit experience, goes back to the list and hides the tab bar", () => {
    expect(mobileTitleForPath(`/admin/experience/${ID}`)).toBe("Edit experience");
    expect(mobileTitleForPath("/admin/experience/new")).toBe("New experience");
    expect(mobileBackHrefForPath(`/admin/experience/${ID}`)).toBe("/admin/experience");
    expect(hidesMobileTabBar(`/admin/experience/${ID}`)).toBe(true);
    expect(hidesMobileTabBar("/admin/experience/new")).toBe(true);
    pathname = `/admin/experience/${ID}`;
    const { container } = render(<AdminShellMobileTabBar />);
    expect(container).toBeEmptyDOMElement();
  });

  it("[EXP-052] the eye button is disabled until the editor reports a live role, then opens it in a new tab", () => {
    pathname = `/admin/experience/${ID}`;
    header();
    expect(screen.getByRole("button", { name: "View on site" })).toBeDisabled();
    act(() =>
      useMobileAppBar.getState().setTrailing(`/admin/experience/${ID}`, {
        href: "/experience/kestrel-labs",
        disabled: false,
        external: true,
      }),
    );
    const link = screen.getByRole("link", { name: "View on site" });
    expect(link).toHaveAttribute("href", "/experience/kestrel-labs");
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("[EXP-052] an editor's override is keyed by its pathname: the list's + never takes it, a late clear keeps the next one", () => {
    const other = "00000000-0000-4000-8000-000000000002";
    act(() =>
      useMobileAppBar.getState().setTrailing(`/admin/experience/${ID}`, {
        href: "/experience/kestrel-labs",
        disabled: false,
        external: true,
      }),
    );
    // The editor is leaving: the list has rendered before the editor's cleanup ran.
    pathname = "/admin/experience";
    header();
    expect(screen.getByRole("link", { name: "Add experience" })).toHaveAttribute(
      "href",
      "/admin/experience/new",
    );
    expect(screen.getByRole("link", { name: "Add experience" })).not.toHaveAttribute("target");
    // Editor A's late cleanup does not clear editor B's override.
    act(() => {
      useMobileAppBar.getState().setTrailing(`/admin/experience/${other}`, { disabled: true });
      useMobileAppBar.getState().clearTrailing(`/admin/experience/${ID}`);
    });
    expect(useMobileAppBar.getState()).toMatchObject({
      path: `/admin/experience/${other}`,
      trailing: { disabled: true },
    });
  });
});
