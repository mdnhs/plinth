import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  hidesMobileTabBar,
  mobileBackHrefForPath,
  mobileTitleForPath,
  mobileTrailingForPath,
} from "../lib/admin-nav";
import { useMobileAppBar } from "../store/mobile-app-bar";

let pathname = "/admin/stack";
vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

const { AdminShellMobileHeader } = await import("../components/admin-shell-chrome");

function header() {
  return render(
    <AdminShellMobileHeader
      ownerName="Alex Rivera"
      siteDomain="alexrivera.dev"
      siteUrl="https://alexrivera.dev"
    />,
  );
}

describe("mobile app bar for Tech stack (OD-183)", () => {
  beforeEach(() => useMobileAppBar.getState().clearTrailing());
  afterEach(() => useMobileAppBar.getState().clearTrailing());

  it("[TEC-050] the page bar is titled Tech stack, goes back to Content and adds a technology with + (?edit=new)", () => {
    expect(mobileTitleForPath("/admin/stack")).toBe("Tech stack");
    expect(mobileBackHrefForPath("/admin/stack")).toBe("/admin/content");
    expect(mobileTrailingForPath("/admin/stack")).toEqual({
      label: "Add technology",
      icon: "plus-sign",
      href: "/admin/stack?edit=new",
    });
    expect(hidesMobileTabBar("/admin/stack")).toBe(false);
    pathname = "/admin/stack";
    header();
    expect(screen.getByRole("link", { name: "Add technology" })).toHaveAttribute(
      "href",
      "/admin/stack?edit=new",
    );
    expect(screen.getByRole("link", { name: "Back" })).toHaveAttribute("href", "/admin/content");
  });

  it("[TEC-050] the page's override handles + itself (the sheet opens in place, no navigation)", () => {
    pathname = "/admin/stack";
    const onClick = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    act(() => useMobileAppBar.getState().setTrailing("/admin/stack", { onClick }));
    header();
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    fireEvent(screen.getByRole("link", { name: "Add technology" }), click);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(click.defaultPrevented).toBe(true);
  });

  it("[TEC-050] a disabled override shows + as a disabled button (the page sets it while there is no group, OD-182)", () => {
    pathname = "/admin/stack";
    act(() => useMobileAppBar.getState().setTrailing("/admin/stack", { disabled: true }));
    header();
    expect(screen.queryByRole("link", { name: "Add technology" })).toBeNull();
    expect(screen.getByRole("button", { name: "Add technology" })).toBeDisabled();
  });
});
