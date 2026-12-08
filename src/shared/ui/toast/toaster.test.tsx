import { act, render, screen, within } from "@testing-library/react";
import { axe } from "vitest-axe";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminSaveBar } from "@/shared/ui/admin/save-bar";
import { Toaster, toast } from "./index";

const region = () => screen.getByRole("region", { name: "Notifications" });

describe("toast() and Toaster", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    act(() => toast.dismissAll());
    vi.useRealTimers();
  });

  it("[DSN-068] toast() returns an id and the toast appears inside the always-present live region", () => {
    render(<Toaster />);
    expect(region().getAttribute("aria-live")).toBe("polite");
    let id = "";
    act(() => {
      id = toast({ type: "success", title: "Experience published", description: "It’s live." });
    });
    expect(id).toMatch(/\S/);
    expect(within(region()).getByRole("status").textContent).toContain("Experience published");
  });

  it("[MSG-056] an action marked offlineDisabled is disabled while the browser is offline and enabled again online", () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    render(<Toaster />);
    act(() => {
      toast({
        type: "success",
        title: "Message deleted",
        description: "From Sample sender A.",
        action: { label: "Undo", onClick: () => {}, offlineDisabled: true },
      });
    });
    expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled();
    online.mockReturnValue(true);
    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    expect(screen.getByRole("button", { name: "Undo" })).toBeEnabled();
    online.mockRestore();
  });

  it("[MSG-090] a description can hold markup (the inbox isolates a sender's name in <bdi>)", () => {
    render(<Toaster />);
    act(() => {
      toast({
        type: "success",
        title: "Message deleted",
        description: (
          <>
            From <bdi>Sample sender A</bdi>.
          </>
        ),
      });
    });
    expect(document.querySelector('[data-slot="toast-description"] bdi')?.textContent).toBe(
      "Sample sender A",
    );
  });

  it("[DSN-068] an error toast is an alert", () => {
    render(<Toaster />);
    act(() => void toast({ type: "error", title: "Could not save" }));
    expect(within(region()).getByRole("alert").textContent).toContain("Could not save");
  });

  it("[DSN-066] each toast() call gets its own id and the toasts stack in call order", () => {
    render(<Toaster />);
    let a = "";
    let b = "";
    act(() => {
      a = toast({ type: "info", title: "First" });
      b = toast({ type: "info", title: "Second" });
    });
    expect(a).not.toBe(b);
    expect(
      within(region())
        .getAllByRole("status")
        .map((t) => t.textContent),
    ).toEqual(["First", "Second"]);
  });

  it("[DSN-066] a toast disappears after 5 seconds (Figma: 5s)", () => {
    render(<Toaster />);
    act(() => void toast({ type: "info", title: "Saved" }));
    act(() => vi.advanceTimersByTime(4999));
    expect(within(region()).queryByRole("status")).not.toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(within(region()).queryByRole("status")).toBeNull();
  });

  it("[DSN-068] the timer pauses while the pointer is over the toasts and resumes after", () => {
    render(<Toaster />);
    act(() => void toast({ type: "info", title: "Saved" }));
    act(() => vi.advanceTimersByTime(3000));
    act(() => region().dispatchEvent(new PointerEvent("pointerover", { bubbles: true })));
    act(() => vi.advanceTimersByTime(10000));
    expect(within(region()).queryByRole("status")).not.toBeNull();
    act(() => region().dispatchEvent(new PointerEvent("pointerout", { bubbles: true })));
    act(() => vi.advanceTimersByTime(1999));
    expect(within(region()).queryByRole("status")).not.toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(within(region()).queryByRole("status")).toBeNull();
  });

  it("[DSN-068] the timer pauses while focus is inside the toasts", () => {
    render(
      <>
        <button type="button">outside</button>
        <Toaster />
      </>,
    );
    act(
      () => void toast({ type: "info", title: "Saved", action: { label: "Undo", onClick() {} } }),
    );
    act(() => screen.getByRole("button", { name: "Undo" }).focus());
    act(() => vi.advanceTimersByTime(10000));
    expect(within(region()).queryByRole("status")).not.toBeNull();
    act(() => screen.getByRole("button", { name: "outside" }).focus());
    act(() => vi.advanceTimersByTime(5000));
    expect(within(region()).queryByRole("status")).toBeNull();
  });

  // Review round 1: removing the hovered or focused toast must not leave the timers paused.
  const expectNextToastAutoDismisses = () => {
    act(() => void toast({ type: "info", title: "Next" }));
    expect(within(region()).queryByRole("status")).not.toBeNull();
    act(() => vi.advanceTimersByTime(5000));
    expect(within(region()).queryByRole("status")).toBeNull();
  };

  it("[DSN-068] after a mouse click on Dismiss, the next toast still auto-dismisses", () => {
    render(<Toaster />);
    act(() => void toast({ type: "info", title: "First" }));
    const close = screen.getByRole("button", { name: "Dismiss notification" });
    act(() => close.dispatchEvent(new PointerEvent("pointerover", { bubbles: true })));
    act(() => close.focus());
    act(() => close.click());
    expectNextToastAutoDismisses();
  });

  it("[DSN-068] after Undo or Dismiss from the keyboard, the next toast still auto-dismisses and focus returns", () => {
    render(
      <>
        <button type="button">opener</button>
        <Toaster />
      </>,
    );
    const opener = screen.getByRole("button", { name: "opener" });
    act(() => opener.focus());
    act(() => void toast({ type: "info", title: "A", action: { label: "Undo", onClick() {} } }));
    act(() => screen.getByRole("button", { name: "Undo" }).focus());
    act(() => screen.getByRole("button", { name: "Undo" }).click());
    expect(document.activeElement).toBe(opener);
    expectNextToastAutoDismisses();

    act(() => void toast({ type: "info", title: "B" }));
    act(() => screen.getByRole("button", { name: "Dismiss notification" }).focus());
    act(() => screen.getByRole("button", { name: "Dismiss notification" }).click());
    expect(document.activeElement).toBe(opener);
    expectNextToastAutoDismisses();
  });

  it("[DSN-068] when the toast under the pointer is removed, the other toasts' timers resume", () => {
    render(<Toaster />);
    let first = "";
    act(() => {
      first = toast({ type: "info", title: "Hovered" });
      toast({ type: "info", title: "Other" });
    });
    const hovered = within(region()).getAllByRole("status")[0]!;
    act(() => hovered.dispatchEvent(new PointerEvent("pointerover", { bubbles: true })));
    act(() => toast.dismiss(first));
    act(() => vi.advanceTimersByTime(5000));
    expect(within(region()).queryByRole("status")).toBeNull();
  });

  it("[DSN-068] the dismiss button and toast.dismiss(id) remove a toast; the action runs then dismisses", () => {
    const undo = vi.fn();
    render(<Toaster />);
    let id = "";
    act(() => {
      id = toast({ type: "info", title: "A" });
      toast({ type: "success", title: "B", action: { label: "Undo", onClick: undo } });
      toast({ type: "info", title: "C" });
    });
    act(() => toast.dismiss(id));
    act(() => screen.getAllByRole("button", { name: "Dismiss notification" })[1]!.click());
    expect(
      within(region())
        .getAllByRole("status")
        .map((t) => t.textContent),
    ).toEqual(["BUndo"]);
    act(() => screen.getByRole("button", { name: "Undo" }).click());
    expect(undo).toHaveBeenCalledOnce();
    expect(within(region()).queryByRole("status")).toBeNull();
  });

  it("[DSN-068] the toaster with toasts passes axe", async () => {
    vi.useRealTimers();
    const { container } = render(<Toaster />);
    act(() => void toast({ type: "success", title: "Experience published", description: "Live." }));
    expect(await axe(container)).toHaveNoViolations();
  });

  it("[ADM-035] while a fixed save bar is shown the toasts sit 16px above it, and go back when it leaves", () => {
    const rect = vi
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: HTMLElement) {
        return (
          this.dataset.slot === "admin-save-bar"
            ? { top: 682, bottom: 744, left: 340, right: 1100, width: 760, height: 62 }
            : { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 }
        ) as DOMRect;
      });
    const bar = (
      <div style={{ position: "fixed", bottom: 24 }}>
        <AdminSaveBar state="saved" />
      </div>
    );
    const view = render(
      <>
        <Toaster />
        {bar}
      </>,
    );
    // jsdom's viewport is 768 high: the bar's top edge is 86px above the bottom, the toasts 16px above that.
    expect(window.innerHeight).toBe(768);
    expect(region().style.bottom).toBe("102px");
    view.rerender(<Toaster />);
    expect(region().style.bottom).toBe("");
    // A save bar in the page flow (not fixed) does not move the toasts.
    view.rerender(
      <>
        <Toaster />
        <AdminSaveBar state="saved" />
      </>,
    );
    expect(region().style.bottom).toBe("");
    rect.mockRestore();
  });
});
