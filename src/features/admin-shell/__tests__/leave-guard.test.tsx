import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LeaveDialog } from "../components/leave-dialog";
import { AdminShellSidebar, AdminShellTopbar } from "../components/admin-shell-chrome";
import { useUnsavedChanges } from "../store/unsaved-changes";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/settings",
  useRouter: () => ({ push }),
}));

beforeEach(() => {
  useUnsavedChanges.getState().reset();
  push.mockReset();
});

afterEach(() => {
  useUnsavedChanges.getState().reset();
});

describe("LeaveDialog and navigation guard", () => {
  it("[ADM-037] navigating via sidebar while dirty opens the Leave without saving dialog; Keep editing preserves edits and restores focus", async () => {
    const user = userEvent.setup();
    render(
      <>
        <AdminShellSidebar
          ownerName="Plinth"
          siteDomain="example.test"
          siteUrl="https://example.test"
        />
        <LeaveDialog />
      </>,
    );

    act(() => {
      useUnsavedChanges.getState().register("general", { dirtyCount: 2 });
    });

    const overviewLink = screen.getByRole("link", { name: "Overview" });
    await user.click(overviewLink);

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Leave without saving?")).toBeInTheDocument();
    expect(
      screen.getByText(
        "You changed 2 fields on this page. If you leave now, those changes are lost.",
      ),
    ).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Keep editing" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(push).not.toHaveBeenCalled();
    expect(useUnsavedChanges.getState().forms.general?.dirtyCount).toBe(2);
    expect(overviewLink).toHaveFocus();
  });

  it("[ADM-037] Discard changes clears dirty state, bumps discardVersion and navigates; Escape keeps edits", async () => {
    const user = userEvent.setup();
    render(
      <>
        <AdminShellTopbar siteUrl="https://example.test" />
        <AdminShellSidebar
          ownerName="Plinth"
          siteDomain="example.test"
          siteUrl="https://example.test"
        />
        <LeaveDialog />
      </>,
    );

    act(() => {
      useUnsavedChanges.getState().register("general", { dirtyCount: 1 });
    });

    const beforeDiscard = useUnsavedChanges.getState().discardVersion;
    await user.click(screen.getByRole("link", { name: "Sections & layout" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(push).not.toHaveBeenCalled();
    expect(useUnsavedChanges.getState().forms.general?.dirtyCount).toBe(1);

    await user.click(screen.getByRole("link", { name: "Sections & layout" }));
    await user.click(await screen.findByRole("button", { name: "Discard changes" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/admin/sections"));
    expect(useUnsavedChanges.getState().discardVersion).toBe(beforeDiscard + 1);
    expect(useUnsavedChanges.getState().forms).toEqual({});
  });

  it("[ADM-027] [ADM-037] a page chosen in the topbar Search Card goes through the guard; the current page only closes", async () => {
    const user = userEvent.setup();
    render(
      <>
        <AdminShellTopbar siteUrl="https://example.test" />
        <LeaveDialog />
      </>,
    );
    const input = screen.getByRole("combobox", { name: "Search or jump to admin pages" });

    await user.click(input);
    await user.type(input, "settings{Enter}");
    expect(input).toHaveAttribute("aria-expanded", "false");
    expect(push).not.toHaveBeenCalled();

    act(() => {
      useUnsavedChanges.getState().register("general", { dirtyCount: 1 });
    });
    await user.click(input);
    await user.type(input, "seo{Enter}");
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Discard changes" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/admin/seo"));

    act(() => {
      useUnsavedChanges.getState().reset();
    });
    await user.click(input);
    await user.type(input, "projects{Enter}");
    await waitFor(() => expect(push).toHaveBeenLastCalledWith("/admin/projects"));
  });

  it("[ADM-038] registers beforeunload only while dirty", () => {
    render(<LeaveDialog />);
    const cleanEvent = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(cleanEvent);
    expect(cleanEvent.defaultPrevented).toBe(false);

    act(() => {
      useUnsavedChanges.getState().register("general", { dirtyCount: 1 });
    });
    const dirtyEvent = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(dirtyEvent);
    expect(dirtyEvent.defaultPrevented).toBe(true);

    act(() => {
      useUnsavedChanges.getState().register("general", { dirtyCount: 0 });
    });
    const clearedEvent = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(clearedEvent);
    expect(clearedEvent.defaultPrevented).toBe(false);
  });
});
