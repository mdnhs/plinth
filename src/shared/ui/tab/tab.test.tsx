import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "vitest-axe";
import { describe, expect, it, vi } from "vitest";
import { Tab, Tabs } from "./tab";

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

  it("[DSN-098] with no selected tab the first tab is the tab stop and arrow keys still work", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(
      <Tabs value="none" onValueChange={onChange} label="Nothing selected">
        <Tab value="a">A</Tab>
        <Tab value="b">B</Tab>
      </Tabs>,
    );
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.getAttribute("tabindex"))).toEqual(["0", "-1"]);
    await user.tab();
    expect(document.activeElement).toBe(tabs[0]);
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(tabs[1]);
    expect(onChange).toHaveBeenLastCalledWith("b");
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
});
