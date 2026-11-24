import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "vitest-axe";
import { describe, expect, it, vi } from "vitest";
import { SegmentedControl } from "./segmented-control";

const options = [
  { value: "all", label: "All" },
  { value: "published", label: "Published" },
  { value: "drafts", label: "Drafts" },
];

function Controlled({ onChange }: { onChange?: (v: string) => void }) {
  const [value, setValue] = useState("all");
  return (
    <SegmentedControl
      label="Posts"
      options={options}
      value={value}
      onValueChange={(v) => {
        setValue(v);
        onChange?.(v);
      }}
    />
  );
}

describe("SegmentedControl", () => {
  it("[DSN-065] is a named radiogroup of radios, one checked", () => {
    render(<Controlled />);
    expect(screen.getByRole("radiogroup", { name: "Posts" })).toBeTruthy();
    expect(screen.getAllByRole("radio")).toHaveLength(3);
    expect(screen.getByRole("radio", { name: "All" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("radio", { name: "Drafts" }).getAttribute("aria-checked")).toBe(
      "false",
    );
  });

  it("[DSN-063] click selects and reports the value; works with any number of options", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Controlled onChange={onChange} />);
    await user.click(screen.getByRole("radio", { name: "Drafts" }));
    expect(onChange).toHaveBeenLastCalledWith("drafts");
  });

  it("[DSN-065] only the checked radio is in the tab order (roving tabindex)", () => {
    render(<Controlled />);
    expect(screen.getByRole("radio", { name: "All" }).tabIndex).toBe(0);
    expect(screen.getByRole("radio", { name: "Published" }).tabIndex).toBe(-1);
  });

  it("[DSN-065] arrow keys move focus and select, wrapping; Home and End jump", async () => {
    const user = userEvent.setup();
    render(<Controlled />);
    await user.tab();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "Published" }).getAttribute("aria-checked")).toBe(
      "true",
    );
    expect(document.activeElement).toBe(screen.getByRole("radio", { name: "Published" }));
    await user.keyboard("{End}");
    expect(screen.getByRole("radio", { name: "Drafts" }).getAttribute("aria-checked")).toBe("true");
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "All" }).getAttribute("aria-checked")).toBe("true");
    await user.keyboard("{ArrowLeft}");
    expect(screen.getByRole("radio", { name: "Drafts" }).getAttribute("aria-checked")).toBe("true");
    await user.keyboard("{Home}");
    expect(screen.getByRole("radio", { name: "All" }).getAttribute("aria-checked")).toBe("true");
  });

  it("[DSN-064] Figma classes: muted track, p 4, gap 2, radius lg; active option on background with shadow-xs", () => {
    render(<Controlled />);
    const group = screen.getByRole("radiogroup");
    for (const c of ["bg-muted", "p-space-1", "gap-space-0-5", "rounded-lg"])
      expect(group.className).toContain(c);
    const active = screen.getByRole("radio", { name: "All" });
    for (const c of ["bg-background", "shadow-xs", "text-foreground", "rounded-md", "h-[30px]"])
      expect(active.className).toContain(c);
    expect(screen.getByRole("radio", { name: "Drafts" }).className).toContain(
      "text-muted-foreground",
    );
  });

  it("[DSN-065] two options work the same (hide option 3)", () => {
    render(
      <SegmentedControl options={options.slice(0, 2)} value="published" onValueChange={() => {}} />,
    );
    expect(screen.getAllByRole("radio")).toHaveLength(2);
  });

  it("[DSN-065] no axe violations", async () => {
    const { container } = render(<Controlled />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
