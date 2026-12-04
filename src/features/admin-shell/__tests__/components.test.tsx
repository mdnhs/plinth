import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { axe } from "vitest-axe";
import { toast } from "@/shared/ui/toast";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/shared/ui/tooltip";
import { AdminProviders } from "../components/admin-toaster";
import { OfflineBanner, useOnline } from "../components/offline-banner";
import { MAIN_ID, SkipLink } from "../components/skip-link";

function setOnline(value: boolean) {
  Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => value });
  window.dispatchEvent(new Event(value ? "online" : "offline"));
}

afterEach(() => {
  setOnline(true);
  toast.dismissAll();
});

describe("SkipLink", () => {
  it("[ADM-070] is the first focusable element and moves focus to <main>", async () => {
    const user = userEvent.setup();
    render(
      <>
        <SkipLink />
        <button type="button">Sidebar item</button>
        <main id={MAIN_ID} tabIndex={-1}>
          Body
        </main>
      </>,
    );
    await user.tab();
    const link = screen.getByRole("link", { name: "Skip to content" });
    expect(link).toHaveFocus();
    expect(link).toHaveAttribute("href", `#${MAIN_ID}`);
    await user.keyboard("{Enter}");
    expect(screen.getByRole("main")).toHaveFocus();
  });

  it("[ADM-072] is visually hidden until focused and shows the focus ring when focused", () => {
    render(<SkipLink />);
    const link = screen.getByRole("link", { name: "Skip to content" });
    expect(link.className).toContain("sr-only");
    expect(link.className).toContain("focus-visible:not-sr-only");
  });
});

function SaveButton() {
  const online = useOnline();
  return (
    <button type="button" disabled={!online}>
      Save
    </button>
  );
}

describe("OfflineBanner", () => {
  it("[ADM-064] shows the amber banner when the browser goes offline and hides it when back online", async () => {
    render(
      <>
        <OfflineBanner />
        <SaveButton />
      </>,
    );
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
    act(() => setOnline(false));
    const banner = await screen.findByRole("status");
    expect(banner).toHaveTextContent("You’re offline.");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    act(() => setOnline(true));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });

  it("[ADM-064] the offline banner has no axe violations", async () => {
    setOnline(false);
    const { container } = render(<OfflineBanner />);
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("AdminProviders", () => {
  it("[ADM-060] mounts one Toaster and a TooltipProvider around the admin pages", async () => {
    render(
      <AdminProviders>
        <Tooltip>
          <TooltipTrigger>Help</TooltipTrigger>
          <TooltipContent>Tip</TooltipContent>
        </Tooltip>
      </AdminProviders>,
    );
    expect(screen.getAllByRole("region", { name: "Notifications" })).toHaveLength(1);
    act(() => {
      toast({ type: "success", title: "Saved" });
    });
    expect(await screen.findByText("Saved")).toBeInTheDocument();
  });
});
