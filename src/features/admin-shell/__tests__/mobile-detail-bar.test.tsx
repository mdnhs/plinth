import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useMobileAppBar } from "../store/mobile-app-bar";

let pathname = "/admin/messages";
vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

const { AdminShellMobileHeader, AdminShellMobileTabBar } =
  await import("../components/admin-shell-chrome");

function shell() {
  return render(
    <>
      <AdminShellMobileHeader
        ownerName="Alex Rivera"
        siteDomain="alexrivera.dev"
        siteUrl="https://alexrivera.dev"
      />
      <AdminShellMobileTabBar />
    </>,
  );
}

describe("a page's Detail app bar override (MSG-066)", () => {
  afterEach(() => useMobileAppBar.getState().clearDetail());

  it("[MSG-066] the Messages root bar becomes the Detail bar 'Message' with Back and the trailing Delete, and the tab bar hides", () => {
    pathname = "/admin/messages";
    const onBack = vi.fn();
    const onDelete = vi.fn();
    const view = shell();
    expect(screen.getByRole("navigation", { name: "Mobile admin" })).toBeInTheDocument();
    act(() =>
      useMobileAppBar.getState().setDetail("/admin/messages", {
        title: "Message",
        onBack,
        trailing: { label: "Delete message", icon: "delete-02", onClick: onDelete },
        hideTabBar: true,
      }),
    );
    expect(
      document.querySelector('[data-slot="mobile-app-bar"]')?.getAttribute("data-variant"),
    ).toBe("detail");
    expect(document.querySelector('[data-slot="mobile-app-bar-title"]')?.textContent).toBe(
      "Message",
    );
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(onBack).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Delete message" }));
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("navigation", { name: "Mobile admin" })).toBeNull();
    view.unmount();
  });

  it("[MSG-066] the override belongs to its route: another page reads none", () => {
    act(() =>
      useMobileAppBar.getState().setDetail("/admin/messages", {
        title: "Message",
        onBack: () => {},
        trailing: { label: "Delete message", icon: "delete-02" },
        hideTabBar: true,
      }),
    );
    pathname = "/admin";
    shell();
    expect(
      document.querySelector('[data-slot="mobile-app-bar"]')?.getAttribute("data-variant"),
    ).toBe("root");
    expect(screen.getByRole("navigation", { name: "Mobile admin" })).toBeInTheDocument();
  });
});
