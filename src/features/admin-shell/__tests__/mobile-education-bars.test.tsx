import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  hidesMobileTabBar,
  mobileBackHrefForPath,
  mobileTitleForPath,
  mobileTrailingForPath,
} from "../lib/admin-nav";
import { useMobileAppBar } from "../store/mobile-app-bar";

let pathname = "/admin/education";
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

describe("mobile app bar for Education (OD-166: the 108:5117 bar)", () => {
  beforeEach(() => useMobileAppBar.getState().clearTrailing());
  afterEach(() => useMobileAppBar.getState().clearTrailing());

  it("[EDU-050] the list bar is titled Education, goes back to Content and adds an entry with + (?edit=new)", () => {
    expect(mobileTitleForPath("/admin/education")).toBe("Education");
    expect(mobileBackHrefForPath("/admin/education")).toBe("/admin/content");
    expect(mobileTrailingForPath("/admin/education")).toEqual({
      label: "Add education",
      icon: "plus-sign",
      href: "/admin/education?edit=new",
    });
    expect(hidesMobileTabBar("/admin/education")).toBe(false);
    pathname = "/admin/education";
    header();
    expect(screen.getByRole("link", { name: "Add education" })).toHaveAttribute(
      "href",
      "/admin/education?edit=new",
    );
    expect(screen.getByRole("link", { name: "Back" })).toHaveAttribute("href", "/admin/content");
  });

  it("[EDU-050] the list's override handles + itself (the sheet opens in place, no navigation)", () => {
    pathname = "/admin/education";
    const onClick = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    act(() => useMobileAppBar.getState().setTrailing("/admin/education", { onClick }));
    header();
    const add = screen.getByRole("link", { name: "Add education" });
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    fireEvent(add, click);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(click.defaultPrevented).toBe(true);
  });

  it("[EDU-050] the override is keyed by pathname: another page's + keeps its own link", () => {
    const onClick = vi.fn();
    act(() => useMobileAppBar.getState().setTrailing("/admin/education", { onClick }));
    pathname = "/admin/projects";
    header();
    fireEvent.click(screen.getByRole("link", { name: "Add project" }));
    expect(onClick).not.toHaveBeenCalled();
  });
});
