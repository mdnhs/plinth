import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "vitest-axe";
import { describe, expect, it, vi } from "vitest";
import { Checkbox } from "./checkbox";

function Controlled({ initial }: { initial: boolean | "indeterminate" }) {
  const [checked, setChecked] = useState<boolean | "indeterminate">(initial);
  return <Checkbox checked={checked} onCheckedChange={setChecked} label="Keep me signed in" />;
}

describe("Checkbox", () => {
  it("[DSN-056] is a checkbox named by its visible label", () => {
    render(<Checkbox checked={false} onCheckedChange={() => {}} label="Keep me signed in" />);
    expect(screen.getByRole("checkbox", { name: "Keep me signed in" })).toBeTruthy();
  });

  it("[DSN-056] a hidden label still names the checkbox (table rows, where the column explains it)", () => {
    render(
      <Checkbox checked={false} onCheckedChange={() => {}} label="Select Skyvoya" labelHidden />,
    );
    expect(screen.getByRole("checkbox", { name: "Select Skyvoya" })).toBeTruthy();
    expect(screen.getByText("Select Skyvoya")).toHaveClass("sr-only");
  });

  it("[DSN-054] unchecked, checked and indeterminate map to aria-checked false, true, mixed", () => {
    const { rerender } = render(<Checkbox checked={false} onCheckedChange={() => {}} label="L" />);
    expect(screen.getByRole("checkbox").getAttribute("aria-checked")).toBe("false");
    rerender(<Checkbox checked onCheckedChange={() => {}} label="L" />);
    expect(screen.getByRole("checkbox").getAttribute("aria-checked")).toBe("true");
    rerender(<Checkbox checked="indeterminate" onCheckedChange={() => {}} label="L" />);
    expect(screen.getByRole("checkbox").getAttribute("aria-checked")).toBe("mixed");
  });

  it("[DSN-054] checked shows the 14px tick-02 glyph, indeterminate the 8x2 dash, unchecked neither", () => {
    const { container, rerender } = render(
      <Checkbox checked={false} onCheckedChange={() => {}} label="L" />,
    );
    expect(container.querySelector("svg")).toBeNull();
    expect(container.querySelector('[data-slot="checkbox-dash"]')).toBeNull();
    rerender(<Checkbox checked onCheckedChange={() => {}} label="L" />);
    expect(container.querySelector("svg")?.getAttribute("width")).toBe("14");
    expect(container.querySelector('[data-slot="checkbox-dash"]')).toBeNull();
    rerender(<Checkbox checked="indeterminate" onCheckedChange={() => {}} label="L" />);
    expect(container.querySelector("svg")).toBeNull();
    const dash = container.querySelector('[data-slot="checkbox-dash"]')!;
    expect(dash.className).toContain("h-0.5");
    expect(dash.className).toContain("w-2");
  });

  it("[DSN-054] reports a boolean: click on the box or the label; indeterminate reports true", async () => {
    const onCheckedChange = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(
      <Checkbox checked={false} onCheckedChange={onCheckedChange} label="Keep me signed in" />,
    );
    await user.click(screen.getByRole("checkbox"));
    expect(onCheckedChange).toHaveBeenLastCalledWith(true);
    await user.click(screen.getByText("Keep me signed in"));
    expect(onCheckedChange).toHaveBeenCalledTimes(2);
    rerender(<Checkbox checked onCheckedChange={onCheckedChange} label="Keep me signed in" />);
    await user.click(screen.getByRole("checkbox"));
    expect(onCheckedChange).toHaveBeenLastCalledWith(false);
    rerender(
      <Checkbox
        checked="indeterminate"
        onCheckedChange={onCheckedChange}
        label="Keep me signed in"
      />,
    );
    await user.click(screen.getByRole("checkbox"));
    expect(onCheckedChange).toHaveBeenLastCalledWith(true);
  });

  it("[DSN-056] Space toggles; a disabled checkbox is not focusable, not clickable and has the muted look", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Controlled initial={false} />);
    await user.tab();
    await user.keyboard(" ");
    expect(screen.getByRole("checkbox").getAttribute("aria-checked")).toBe("true");
    unmount();
    const onCheckedChange = vi.fn();
    render(<Checkbox checked={false} onCheckedChange={onCheckedChange} label="L" disabled />);
    const box = screen.getByRole("checkbox") as HTMLButtonElement;
    await user.tab();
    expect(document.activeElement).not.toBe(box);
    await user.click(box);
    expect(onCheckedChange).not.toHaveBeenCalled();
    expect(box.className).toContain("data-[state=unchecked]:disabled:bg-muted");
    expect(screen.getByText("L").className).toContain("text-muted-foreground");
  });

  it("[DSN-055] Figma classes: 18px box, radius xs, 1.5px input stroke, primary when checked", () => {
    render(<Checkbox checked onCheckedChange={() => {}} label="L" />);
    const box = screen.getByRole("checkbox");
    for (const c of [
      "size-[18px]",
      "rounded-xs",
      "data-[state=unchecked]:shadow-[inset_0_0_0_1.5px_var(--input)]",
      "bg-background",
      "data-[state=checked]:bg-primary",
      "focus-visible:ring-focus",
    ])
      expect(box.className).toContain(c);
  });

  it("[DSN-056] no axe violations (all four states)", async () => {
    for (const props of [
      { checked: false },
      { checked: true },
      { checked: "indeterminate" as const },
      { checked: false, disabled: true },
    ]) {
      const { container, unmount } = render(
        <Checkbox {...props} onCheckedChange={() => {}} label="Keep me signed in" />,
      );
      expect(await axe(container)).toHaveNoViolations();
      unmount();
    }
  });
});
