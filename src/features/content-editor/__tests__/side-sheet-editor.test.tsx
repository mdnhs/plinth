import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { LeaveDialog, useUnsavedChanges } from "@/features/admin-shell/client";
import { SideSheetEditor } from "../components/side-sheet-editor";

function renderSheet(dirtyCount: number, onRequestClose = vi.fn(), mobileFooter?: ReactNode) {
  render(
    <>
      <SideSheetEditor
        open
        title="Edit education"
        description="Changes publish when you click Save."
        dirtyCount={dirtyCount}
        noun="entry"
        formId="test-sheet"
        onRequestClose={onRequestClose}
        footer={<button type="button">Save changes</button>}
        mobileFooter={mobileFooter}
      >
        <label>
          Degree
          <input defaultValue="BSc" />
        </label>
      </SideSheetEditor>
      <LeaveDialog />
    </>,
  );
  return onRequestClose;
}

/** Below lg the sheet is the bottom-sheet form (EDU-051): `matchMedia("(min-width: 64rem)")` answers `desktop`. */
function mockLayout(desktop: boolean) {
  window.matchMedia = vi.fn((query: string) => ({
    matches: query.includes("64rem") ? desktop : false,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

const originalMatchMedia = window.matchMedia;
const originalScrollIntoView = HTMLElement.prototype.scrollIntoView;
const originalInnerHeight = Object.getOwnPropertyDescriptor(window, "innerHeight");
afterEach(() => {
  act(() => useUnsavedChanges.getState().reset());
  window.matchMedia = originalMatchMedia;
  Object.defineProperty(window, "visualViewport", { configurable: true, value: undefined });
  HTMLElement.prototype.scrollIntoView = originalScrollIntoView;
  if (originalInnerHeight) Object.defineProperty(window, "innerHeight", originalInnerHeight);
});

/** A fake `visualViewport` (an overlaying keyboard changes `height` and `offsetTop`, a pinch changes `scale`). */
function fakeViewport() {
  const viewport = Object.assign(new EventTarget(), { height: 844, offsetTop: 0, scale: 1 });
  Object.defineProperty(window, "visualViewport", { configurable: true, value: viewport });
  Object.defineProperty(window, "innerHeight", { configurable: true, value: 844 });
  return viewport;
}

/** Fires a viewport event and lets the frame-throttled update run. */
async function fire(viewport: EventTarget, type: "resize" | "scroll") {
  await act(async () => {
    viewport.dispatchEvent(new Event(type));
    await new Promise((r) => requestAnimationFrame(() => r(null)));
  });
}

describe("SideSheetEditor", () => {
  it("[EDU-085] is a dialog named by its title and described by its subtitle, axe clean", async () => {
    renderSheet(0);
    const dialog = screen.getByRole("dialog", { name: "Edit education" });
    expect(dialog).toHaveAccessibleDescription("Changes publish when you click Save.");
    expect(dialog).toHaveAttribute("data-slot", "side-sheet");
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it("[EDU-038] a clean sheet closes at once from Close", async () => {
    const onClose = renderSheet(0);
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("[EDU-038] the scrim closes on a primary press only (not a right click or a touch that may scroll)", () => {
    const onClose = renderSheet(0);
    const scrim = document.querySelector<HTMLElement>('[data-slot="sheet-overlay"]')!;
    fireEvent.pointerDown(scrim, { button: 2, pointerType: "mouse" });
    fireEvent.pointerDown(scrim, { button: 0, pointerType: "touch" });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.pointerDown(scrim, { button: 0, pointerType: "mouse" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("[EDU-038] a dirty sheet asks the leave dialog with the field count before closing", async () => {
    const onClose = renderSheet(2);
    expect(useUnsavedChanges.getState().forms["test-sheet"]).toEqual({
      dirtyCount: 2,
      noun: "entry",
    });
    await userEvent.keyboard("{Escape}");
    expect(await screen.findByText("Leave without saving?")).toBeInTheDocument();
    expect(
      screen.getByText(
        "You changed 2 fields on this entry. If you leave now, those changes are lost.",
      ),
    ).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    await userEvent.click(await screen.findByRole("button", { name: "Discard changes" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  it("[EDU-038] a touch tap on the scrim closes once, through its click (a scrolling touch makes no click)", () => {
    const onClose = renderSheet(0);
    const scrim = document.querySelector<HTMLElement>('[data-slot="sheet-overlay"]')!;
    const click = (pointerType: string) => {
      const event = new MouseEvent("click", { bubbles: true, cancelable: true });
      Object.defineProperty(event, "pointerType", { value: pointerType });
      fireEvent(scrim, event);
    };
    fireEvent.pointerDown(scrim, { button: 0, pointerType: "touch" });
    expect(onClose).not.toHaveBeenCalled();
    click("touch");
    expect(onClose).toHaveBeenCalledTimes(1);
    // A mouse press already closed on pointerdown: its click must not close a second time.
    click("mouse");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("[EDU-051] below lg the sheet is the bottom-sheet form: grabber, the mobile footer only, still a named dialog", async () => {
    mockLayout(false);
    renderSheet(0, vi.fn(), <button type="button">Mobile save</button>);
    const dialog = screen.getByRole("dialog", { name: "Edit education" });
    expect(dialog).toHaveAttribute("data-layout", "bottom");
    expect(dialog).toHaveAccessibleDescription("Changes publish when you click Save.");
    const grabber = dialog.querySelector('[data-slot="side-sheet-grabber"]');
    expect(grabber).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByRole("button", { name: "Mobile save" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();
    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it("[EDU-051] from lg up the sheet is the side panel with the desktop footer and no grabber", () => {
    mockLayout(true);
    renderSheet(0, vi.fn(), <button type="button">Mobile save</button>);
    const dialog = screen.getByRole("dialog", { name: "Edit education" });
    expect(dialog).toHaveAttribute("data-layout", "panel");
    expect(dialog.querySelector('[data-slot="side-sheet-grabber"]')).toBeNull();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mobile save" })).toBeNull();
  });

  it("[EDU-051] the on-screen keyboard lifts the sheet above it and the focused field scrolls into view", async () => {
    mockLayout(false);
    const viewport = fakeViewport();
    const scrolled = vi.fn();
    HTMLElement.prototype.scrollIntoView = scrolled;
    renderSheet(0, vi.fn(), <button type="button">Mobile save</button>);
    const dialog = screen.getByRole("dialog", { name: "Edit education" });
    expect(dialog).toHaveAttribute("data-layout", "bottom");
    const field = screen.getByRole("textbox", { name: "Degree" });
    act(() => field.focus());
    scrolled.mockClear();
    viewport.height = 500;
    await fire(viewport, "resize");
    expect(dialog.style.getPropertyValue("--sheet-keyboard-inset")).toBe("344px");
    expect(dialog).toHaveAttribute("data-keyboard", "open");
    expect(scrolled).toHaveBeenCalled();
    expect(scrolled.mock.contexts.at(-1)).toBe(field);
    viewport.height = 844;
    await fire(viewport, "resize");
    expect(dialog.style.getPropertyValue("--sheet-keyboard-inset")).toBe("0px");
    expect(dialog).not.toHaveAttribute("data-keyboard");
  });

  it("[EDU-051] an overlaying keyboard that pans the viewport (scroll, no resize) moves the inset with it", async () => {
    mockLayout(false);
    const viewport = fakeViewport();
    renderSheet(0, vi.fn(), <button type="button">Mobile save</button>);
    const dialog = screen.getByRole("dialog", { name: "Edit education" });
    expect(dialog).toHaveAttribute("data-layout", "bottom");
    viewport.height = 544;
    await fire(viewport, "resize");
    expect(dialog.style.getPropertyValue("--sheet-keyboard-inset")).toBe("300px");
    viewport.offsetTop = 100;
    await fire(viewport, "scroll");
    expect(dialog.style.getPropertyValue("--sheet-keyboard-inset")).toBe("200px");
  });

  it("[EDU-051] a pinch zoom (scale not 1) does not move the sheet", async () => {
    mockLayout(false);
    const viewport = fakeViewport();
    renderSheet(0, vi.fn(), <button type="button">Mobile save</button>);
    const dialog = screen.getByRole("dialog", { name: "Edit education" });
    expect(dialog).toHaveAttribute("data-layout", "bottom");
    Object.assign(viewport, { scale: 1.5, height: 562, offsetTop: 40 });
    await fire(viewport, "resize");
    await fire(viewport, "scroll");
    // No inset was taken from the zoomed viewport (none was set before it either).
    expect(["", "0px"]).toContain(dialog.style.getPropertyValue("--sheet-keyboard-inset"));
    expect(dialog).not.toHaveAttribute("data-keyboard");
  });

  it("[EDU-051] from lg up the keyboard handling does not run (no inset, no scrolling on focus)", async () => {
    mockLayout(true);
    const viewport = fakeViewport();
    const scrolled = vi.fn();
    HTMLElement.prototype.scrollIntoView = scrolled;
    renderSheet(0, vi.fn(), <button type="button">Mobile save</button>);
    const dialog = screen.getByRole("dialog", { name: "Edit education" });
    expect(dialog).toHaveAttribute("data-layout", "panel");
    act(() => screen.getByRole("textbox", { name: "Degree" }).focus());
    viewport.height = 500;
    await fire(viewport, "resize");
    expect(dialog.style.getPropertyValue("--sheet-keyboard-inset")).toBe("");
    expect(scrolled).not.toHaveBeenCalled();
  });
});
