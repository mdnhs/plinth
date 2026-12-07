import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { MobileActionBar } from "./mobile-action-bar";
import { MobileAppBar } from "./mobile-app-bar";
import { MobileTabBar, type MobileTabBarItem } from "./mobile-tab-bar";

const sampleTabs: readonly MobileTabBarItem[] = [
  { id: "overview", label: "Overview", icon: "dashboard-square-01", href: "/admin" },
  { id: "content", label: "Content", icon: "layers-01", href: "/admin/content" },
  { id: "inbox", label: "Inbox", icon: "inbox", href: "/admin/messages", unread: 2 },
  { id: "site", label: "Site", icon: "settings-01", href: "/admin/site" },
];

describe("Admin mobile bars", () => {
  it("[ADM-015] MobileAppBar root and detail expose accessible controls and actions", async () => {
    const user = userEvent.setup();
    const onSearch = vi.fn();
    const onAccount = vi.fn();
    const onBack = vi.fn();

    const { container, rerender } = render(
      <MobileAppBar
        type="root"
        title="Overview"
        owner={{ name: "Alex Rivera" }}
        onSearch={onSearch}
        onAccount={onAccount}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Search or jump to" }));
    await user.click(screen.getByRole("button", { name: "Account menu" }));
    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onAccount).toHaveBeenCalledTimes(1);
    expect(await axe(container)).toHaveNoViolations();

    rerender(<MobileAppBar type="detail" title="Experience" onBack={onBack} />);
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(await axe(container)).toHaveNoViolations();
  });

  it("[ADM-016] [ADM-071] MobileTabBar marks active tab aria-current=page and exposes unread label cleanly", async () => {
    const { container } = render(<MobileTabBar items={sampleTabs} activeId="overview" />);

    expect(screen.getByRole("navigation", { name: "Mobile admin" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Overview" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Inbox, 2 unread" })).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("[ADM-035] MobileActionBar enforces button disabled states across dirty, saving, and saved", async () => {
    const { container, rerender } = render(
      <MobileActionBar
        state="dirty"
        dirtyCount={3}
        onDiscard={() => {}}
        onSaveDraft={() => {}}
        onPublish={() => {}}
      />,
    );
    expect(screen.getByRole("button", { name: "Save draft" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Publish" })).toBeEnabled();
    expect(await axe(container)).toHaveNoViolations();

    rerender(<MobileActionBar state="saving" />);
    expect(screen.getByRole("button", { name: "Save draft" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Publishing…" })).toBeDisabled();

    rerender(<MobileActionBar state="saved" savedDetail="2 min ago" />);
    expect(screen.getByRole("button", { name: "Save draft" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Publish" })).toBeEnabled();
  });
  it("[ADM-064] MobileActionBar disables Save draft, Publish and Discard while saving is impossible", () => {
    render(
      <MobileActionBar
        state="dirty"
        dirtyCount={2}
        disabled
        onDiscard={vi.fn()}
        onSaveDraft={vi.fn()}
        onPublish={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "Save draft" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Publish" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Discard" })).toBeDisabled();
  });

  it("[EDU-051] MobileActionBar with one Save button and a Delete link (a form whose Save publishes)", async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    const onSave = vi.fn();
    const { container, rerender } = render(
      <MobileActionBar
        state="dirty"
        dirtyCount={2}
        single={{ label: "Save changes", busyLabel: "Saving…" }}
        statusAction={{ label: "Delete", onClick: onDelete, destructive: true }}
        onPublish={onSave}
      />,
    );
    expect(screen.queryByRole("button", { name: "Save draft" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Discard" })).toBeNull();
    expect(screen.getByText("Unsaved changes · 2 fields")).toBeInTheDocument();
    const del = screen.getByRole("button", { name: "Delete" });
    expect(del).toHaveClass("text-destructive");
    await user.click(del);
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(await axe(container)).toHaveNoViolations();

    rerender(
      <MobileActionBar
        state="saving"
        single={{ label: "Save changes", busyLabel: "Saving…" }}
        statusAction={{ label: "Delete", onClick: onDelete, destructive: true }}
      />,
    );
    expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();

    rerender(
      <MobileActionBar
        state="idle"
        single={{ label: "Add education", busyLabel: "Saving…" }}
        onPublish={onSave}
      />,
    );
    expect(screen.getByRole("button", { name: "Add education" })).toBeEnabled();
    expect(container.querySelector('[data-slot="mobile-action-bar-status"]')).toHaveTextContent("");

    rerender(
      <MobileActionBar
        state="saved"
        disabled
        single={{ label: "Save changes", busyLabel: "Saving…" }}
        statusAction={{ label: "Delete", onClick: onDelete, destructive: true }}
      />,
    );
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();
  });
});
