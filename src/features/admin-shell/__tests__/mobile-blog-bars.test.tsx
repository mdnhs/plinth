import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  hidesMobileTabBar,
  mobileBackHrefForPath,
  mobileSearchForPath,
  mobileTitleForPath,
  mobileTrailingForPath,
} from "../lib/admin-nav";
import { useMobileAppBar } from "../store/mobile-app-bar";

let pathname = "/admin/blog";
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

describe("mobile app bar and tab bar for the Blog (OD-198, undrawn)", () => {
  beforeEach(() => useMobileAppBar.getState().clearTrailing());
  afterEach(() => useMobileAppBar.getState().clearTrailing());

  it("[BLG-050] the list bar is titled Blog, goes back to Content, writes a post with + and has a search icon", () => {
    expect(mobileTitleForPath("/admin/blog")).toBe("Blog");
    expect(mobileBackHrefForPath("/admin/blog")).toBe("/admin/content");
    expect(mobileTrailingForPath("/admin/blog")).toEqual({
      label: "Write a post",
      icon: "plus-sign",
      href: "/admin/blog/new",
    });
    expect(mobileSearchForPath("/admin/blog")).toEqual({
      label: "Search posts",
      icon: "search-01",
    });
    expect(mobileSearchForPath("/admin/projects")).toBeNull();
    expect(hidesMobileTabBar("/admin/blog")).toBe(false);
    pathname = "/admin/blog";
    header();
    expect(screen.getByRole("link", { name: "Write a post" })).toHaveAttribute(
      "href",
      "/admin/blog/new",
    );
    expect(screen.getByRole("link", { name: "Back" })).toHaveAttribute("href", "/admin/content");
    expect(screen.getByRole("button", { name: "Search posts" })).toBeInTheDocument();
  });

  it("[BLG-050] the search icon runs the list's override and reports whether the search is open", () => {
    pathname = "/admin/blog";
    const onClick = vi.fn();
    act(() =>
      useMobileAppBar
        .getState()
        .setSearch("/admin/blog", { onClick, expanded: true, controls: "blog-mobile-search" }),
    );
    header();
    const button = screen.getByRole("button", { name: "Search posts" });
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(button).toHaveAttribute("aria-controls", "blog-mobile-search");
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("[BLG-052] the editor bar is titled Edit post or New post, goes back to the list and hides the tab bar", () => {
    expect(mobileTitleForPath(`/admin/blog/${ID}`)).toBe("Edit post");
    expect(mobileTitleForPath("/admin/blog/new")).toBe("New post");
    expect(mobileBackHrefForPath(`/admin/blog/${ID}`)).toBe("/admin/blog");
    expect(hidesMobileTabBar(`/admin/blog/${ID}`)).toBe(true);
    expect(hidesMobileTabBar("/admin/blog/new")).toBe(true);
    // The preview route is not the editor.
    expect(hidesMobileTabBar(`/admin/blog/${ID}/preview`)).toBe(false);
    expect(mobileSearchForPath(`/admin/blog/${ID}`)).toBeNull();
    pathname = `/admin/blog/${ID}`;
    const { container } = render(<AdminShellMobileTabBar />);
    expect(container).toBeEmptyDOMElement();
  });

  it("[BLG-052] the eye is Preview: disabled until the editor sets it, then it runs the editor's preview", () => {
    expect(mobileTrailingForPath(`/admin/blog/${ID}`)).toEqual({
      label: "Preview",
      icon: "view",
      disabled: true,
    });
    pathname = `/admin/blog/${ID}`;
    header();
    expect(screen.getByRole("button", { name: "Preview" })).toBeDisabled();
    const onClick = vi.fn();
    act(() =>
      useMobileAppBar.getState().setTrailing(`/admin/blog/${ID}`, { disabled: false, onClick }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("[BLG-050] the list's search override never shows on another route", () => {
    act(() => useMobileAppBar.getState().setSearch("/admin/blog", { expanded: true }));
    pathname = `/admin/blog/${ID}`;
    header();
    expect(screen.queryByRole("button", { name: "Search posts" })).toBeNull();
  });
});
