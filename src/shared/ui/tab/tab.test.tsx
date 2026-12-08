import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "vitest-axe";
import { describe, expect, it, vi } from "vitest";
import { Tab, Tabs, __resetTabsWarningsForTests } from "./tab";

function Live({ onChange }: { onChange?: (v: string) => void }) {
  const [v, setV] = useState("all");
  return (
    <Tabs
      value={v}
      onValueChange={(n) => {
        onChange?.(n);
        setV(n);
      }}
      label="Messages"
    >
      <Tab value="all" count={12}>
        All
      </Tab>
      <Tab value="unread" count={3}>
        Unread
      </Tab>
      <Tab value="archived">Archived</Tab>
    </Tabs>
  );
}

describe("Tab", () => {
  it("[DSN-096] Default: Label/Nav muted text, no underline, count pill muted", () => {
    render(
      <Tabs value="x" onValueChange={() => {}}>
        <Tab value="a" count="12">
          All
        </Tab>
        <Tab value="x">Other</Tab>
      </Tabs>,
    );
    const tab = screen.getByRole("tab", { name: /All/ });
    for (const c of [
      "text-label-nav",
      "text-muted-foreground",
      "pt-space-2-5",
      "pb-space-3",
      "px-space-0-5",
      "gap-space-1-5",
    ])
      expect(tab.className).toContain(c);
    expect(tab.className).not.toContain("border-b-2");
    expect(tab.getAttribute("aria-selected")).toBe("false");
    const pill = tab.querySelector("[data-slot=tab-count]") as HTMLElement;
    for (const c of ["bg-muted", "rounded-full", "px-space-1-5", "py-px", "text-muted-foreground"])
      expect(pill.className).toContain(c);
  });

  it("[DSN-096] Active: Label/Strong foreground text, 2px foreground underline, count pill foreground", () => {
    render(
      <Tab active count={12}>
        All
      </Tab>,
    );
    const tab = screen.getByRole("tab");
    for (const c of ["text-label-strong", "text-foreground", "border-b-2", "border-foreground"])
      expect(tab.className).toContain(c);
    expect(tab.getAttribute("aria-selected")).toBe("true");
    expect(tab.querySelector("[data-slot=tab-count]")!.className).toContain("text-foreground");
  });

  it("[MSG-050] the Messages toolbar tabs sit 24 apart (95:2325); the default row keeps 20", () => {
    const { unmount } = render(
      <Tabs value="a" onValueChange={() => {}} label="Inbox" gap={24}>
        <Tab value="a">A</Tab>
      </Tabs>,
    );
    expect(screen.getByRole("tablist").className.split(/\s+/)).toContain("gap-space-6");
    unmount();
    render(
      <Tabs value="a" onValueChange={() => {}} label="Inbox">
        <Tab value="a">A</Tab>
      </Tabs>,
    );
    expect(screen.getByRole("tablist").className.split(/\s+/)).toContain("gap-space-5");
  });

  it("[MSG-096] countLabel adds visually hidden words after the count, so the tab's text is 'New,' + '2 messages'", () => {
    render(
      <Tabs value="new" onValueChange={() => {}} label="Message status">
        <Tab value="new" count={2} countLabel="messages">
          New<span className="sr-only">,</span>
        </Tab>
      </Tabs>,
    );
    // Chrome reads "New, 2 messages" (the flex items are separate words; the e2e asserts the name there); jsdom
    // joins the parts without spaces, so the structure is checked here.
    const tab = screen.getByRole("tab");
    expect(tab.textContent).toBe("New,2 messages");
    expect(tab.querySelector('[data-slot="tab-count"]')?.textContent).toBe("2 messages");
    expect(tab.querySelector('[data-slot="tab-count"] .sr-only')?.textContent).toBe(" messages");
  });

  it("[DSN-098] tablist: one tab in the tab order (roving tabindex), selected tab is tabbable", () => {
    render(<Live />);
    expect(screen.getByRole("tablist", { name: "Messages" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /All/ }).getAttribute("tabindex")).toBe("0");
    expect(screen.getByRole("tab", { name: /Unread/ }).getAttribute("tabindex")).toBe("-1");
  });

  it("[DSN-098] Arrow keys, Home and End move focus and activate (automatic), wrapping around", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Live onChange={onChange} />);
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: /All/ }));
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: /Unread/ }));
    expect(onChange).toHaveBeenLastCalledWith("unread");
    expect(screen.getByRole("tab", { name: /Unread/ }).getAttribute("aria-selected")).toBe("true");
    await user.keyboard("{End}");
    expect(onChange).toHaveBeenLastCalledWith("archived");
    await user.keyboard("{ArrowRight}");
    expect(onChange).toHaveBeenLastCalledWith("all");
    await user.keyboard("{ArrowLeft}");
    expect(onChange).toHaveBeenLastCalledWith("archived");
    await user.keyboard("{Home}");
    expect(onChange).toHaveBeenLastCalledWith("all");
  });

  it("[DSN-098] clicking a tab activates it; focus shows the ring without touching the border; axe clean", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    const { container } = render(<Live onChange={onChange} />);
    await user.click(screen.getByRole("tab", { name: /Archived/ }));
    expect(onChange).toHaveBeenCalledWith("archived");
    const cls = screen.getByRole("tab", { name: /Archived/ }).className;
    // Not `ring-focus`: it sets border-width 1px and would replace the Active underline while focused.
    expect(cls).toContain(
      "focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--brand)_30%,transparent)]",
    );
    expect(cls).toContain("focus-visible:outline-ring");
    expect(cls).not.toContain("ring-focus");
    expect(await axe(container)).toHaveNoViolations();
  });

  it("[DSN-098] a tab without a value can be reached by arrow keys and activated through its own onClick", async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    render(
      <Tabs value="a" onValueChange={() => {}}>
        <Tab value="a">A</Tab>
        <Tab onClick={onClick}>B</Tab>
      </Tabs>,
    );
    await user.tab();
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: "B" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  const stops = () => screen.getAllByRole("tab").map((t) => t.getAttribute("tabindex"));

  it("[DSN-098] exactly one tab stop at every step while the controlled value goes a -> b -> c -> a", () => {
    function Harness({ value }: { value: string }) {
      return (
        <Tabs value={value} onValueChange={() => {}}>
          <Tab value="a">A</Tab>
          <Tab value="b">B</Tab>
          <Tab value="c">C</Tab>
        </Tabs>
      );
    }
    const { rerender } = render(<Harness value="a" />);
    expect(stops()).toEqual(["0", "-1", "-1"]);
    rerender(<Harness value="b" />);
    expect(stops()).toEqual(["-1", "0", "-1"]);
    rerender(<Harness value="c" />);
    expect(stops()).toEqual(["-1", "-1", "0"]);
    rerender(<Harness value="a" />);
    expect(stops()).toEqual(["0", "-1", "-1"]);
  });

  it("[DSN-098] clicking, Enter and Space on the focused selected tab keep the same focused node (no remount)", async () => {
    const user = userEvent.setup();
    render(<Live />);
    await user.tab();
    const node = document.activeElement;
    expect(node).toBe(screen.getByRole("tab", { name: /All/ }));
    await user.keyboard("{Enter}");
    expect(document.activeElement).toBe(node);
    await user.keyboard(" ");
    expect(document.activeElement).toBe(node);
    await user.click(node as HTMLElement);
    expect(document.activeElement).toBe(node);
    // Moving selection by arrow keys keeps one stable node per tab as well.
    const unread = screen.getByRole("tab", { name: /Unread/ });
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: /Unread/ })).toBe(unread);
    expect(document.activeElement).toBe(unread);
  });

  describe("misuse warnings", () => {
    it("[DSN-098] a value that matches no tab warns exactly once, a re-render does not warn again", () => {
      __resetTabsWarningsForTests();
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      const ui = (
        <Tabs value="none" onValueChange={() => {}}>
          <Tab value="a">A</Tab>
          <Tab value="b">B</Tab>
        </Tabs>
      );
      const { rerender } = render(ui);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0]![0])).toContain("matches no <Tab value>");
      rerender(ui);
      rerender(
        <Tabs value="still-none" onValueChange={() => {}}>
          <Tab value="a">A</Tab>
        </Tabs>,
      );
      expect(warn).toHaveBeenCalledTimes(1);
      warn.mockRestore();
    });

    it("[DSN-098] a Tab without a value inside Tabs warns exactly once", () => {
      __resetTabsWarningsForTests();
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      const ui = (
        <Tabs value="a" onValueChange={() => {}}>
          <Tab value="a">A</Tab>
          <Tab>B</Tab>
          <Tab>C</Tab>
        </Tabs>
      );
      const { rerender } = render(ui);
      rerender(ui);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0]![0])).toContain("needs a `value`");
      warn.mockRestore();
    });

    it("[DSN-098] a valid tablist does not warn", () => {
      __resetTabsWarningsForTests();
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      render(<Live />);
      expect(warn).not.toHaveBeenCalled();
      warn.mockRestore();
    });
  });
});
