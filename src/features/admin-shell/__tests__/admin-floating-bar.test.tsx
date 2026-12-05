import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { AdminFloatingBar } from "../components/admin-floating-bar";
import { AdminSidebarStateProvider, AdminSidebarToggle } from "../components/admin-sidebar-state";

function setup(initialCollapsed: boolean) {
  render(
    <AdminSidebarStateProvider initialCollapsed={initialCollapsed}>
      <AdminSidebarToggle />
      <AdminFloatingBar data-testid="bar">
        <span>Save bar</span>
      </AdminFloatingBar>
    </AdminSidebarStateProvider>,
  );
  return screen.getByTestId("bar").parentElement!;
}

describe("AdminFloatingBar", () => {
  it("[ADM-035] [ADM-019] the floating SaveBar is centred on the content column: left edge 24px past the 256px sidebar, 24px past the 64px rail when collapsed", async () => {
    const user = userEvent.setup();
    const frame = setup(false);
    expect(frame).toHaveAttribute("data-sidebar", "expanded");
    expect(frame.className).toContain("lg:left-[280px]");
    expect(screen.getByText("Save bar")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    expect(frame).toHaveAttribute("data-sidebar", "collapsed");
    expect(frame.className).toContain("lg:left-[88px]");
    expect(frame.className).not.toContain("lg:left-[280px]");
  });

  it("[ADM-019] a page reloaded with the sidebar collapsed starts with the rail offset", () => {
    expect(setup(true).className).toContain("lg:left-[88px]");
  });
});
