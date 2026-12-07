import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "vitest-axe";
import { describe, expect, it, vi } from "vitest";
import { Switch } from "./switch";

function Controlled({ initial = false, disabled }: { initial?: boolean; disabled?: boolean }) {
  const [on, setOn] = useState(initial);
  return <Switch checked={on} onCheckedChange={setOn} label="Notifications" disabled={disabled} />;
}

describe("Switch", () => {
  it("[DSN-053] is a switch named by its visible label", () => {
    render(<Controlled />);
    const sw = screen.getByRole("switch", { name: "Notifications" });
    expect(sw.getAttribute("aria-checked")).toBe("false");
  });

  it("[DSN-053] describedBy wires a helper line to the switch's description", () => {
    render(
      <>
        <Switch checked onCheckedChange={() => {}} label="Show on site" describedBy="helper" />
        <p id="helper">Hidden entries stay here as drafts.</p>
      </>,
    );
    expect(screen.getByRole("switch", { name: "Show on site" })).toHaveAccessibleDescription(
      "Hidden entries stay here as drafts.",
    );
  });

  it("[DSN-051] reports the new value on click and on the label, and follows `checked`", async () => {
    const onCheckedChange = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(
      <Switch checked={false} onCheckedChange={onCheckedChange} label="Notifications" />,
    );
    await user.click(screen.getByRole("switch"));
    expect(onCheckedChange).toHaveBeenLastCalledWith(true);
    // Controlled: nothing changes until the parent passes the new value.
    expect(screen.getByRole("switch").getAttribute("aria-checked")).toBe("false");
    await user.click(screen.getByText("Notifications"));
    expect(onCheckedChange).toHaveBeenCalledTimes(2);
    rerender(<Switch checked onCheckedChange={onCheckedChange} label="Notifications" />);
    expect(screen.getByRole("switch").getAttribute("aria-checked")).toBe("true");
  });

  it("[DSN-053] Space toggles it from the keyboard; a disabled switch is not focusable and does not toggle", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Controlled />);
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("switch"));
    await user.keyboard(" ");
    expect(screen.getByRole("switch").getAttribute("aria-checked")).toBe("true");
    unmount();
    render(<Controlled disabled />);
    await user.tab();
    expect(document.activeElement).not.toBe(screen.getByRole("switch"));
    await user.click(screen.getByRole("switch"));
    expect(screen.getByRole("switch").getAttribute("aria-checked")).toBe("false");
    expect((screen.getByRole("switch") as HTMLButtonElement).disabled).toBe(true);
  });

  it("[DSN-051] Figma classes: 36x20 track, brand On, muted Off with the input border, 16px thumb", () => {
    const { rerender } = render(<Switch checked onCheckedChange={() => {}} label="L" />);
    const sw = screen.getByRole("switch");
    for (const c of [
      "h-5",
      "w-9",
      "rounded-full",
      "data-[state=checked]:bg-brand",
      "bg-muted",
      "data-[state=unchecked]:border-input",
      "focus-visible:ring-focus",
    ])
      expect(sw.className).toContain(c);
    expect(sw.querySelector('[data-slot="switch-thumb"]')?.className).toContain("size-4");
    rerender(<Switch checked={false} onCheckedChange={() => {}} label="L" />);
    expect(screen.getByRole("switch").getAttribute("data-state")).toBe("unchecked");
  });

  it("[DSN-053] expandedTouchTarget is a centred 44x44 box whatever the track's border (unchecked, checked)", () => {
    const target = [
      "after:absolute",
      "after:top-1/2",
      "after:left-1/2",
      "after:size-11",
      "after:-translate-x-1/2",
      "after:-translate-y-1/2",
    ];
    for (const checked of [false, true]) {
      const { unmount } = render(
        <Switch checked={checked} onCheckedChange={() => {}} label="L" expandedTouchTarget />,
      );
      const classes = screen.getByRole("switch").className.split(/\s+/);
      for (const c of target) expect(classes).toContain(c);
      // No state-keyed or inset-based hit area: those shrink to 42 when a border appears (focus, forced colors).
      expect(classes.filter((c) => /after:.*inset/.test(c))).toEqual([]);
      unmount();
    }
    render(<Switch checked onCheckedChange={() => {}} label="L" />);
    expect(screen.getByRole("switch").className).not.toContain("after:size-11");
  });

  it("[DSN-053] labelStart puts the Label/Small label before the switch (gap 10) and keeps it naming the switch", () => {
    const { container } = render(
      <Switch checked onCheckedChange={() => {}} label="Show badge" labelStart />,
    );
    const field = container.querySelector('[data-slot="switch-field"]')!;
    expect(field.className).toContain("flex-row-reverse");
    expect(field.className).toContain("gap-space-2-5");
    expect(container.querySelector('[data-slot="switch-label"]')!.className).toContain(
      "text-label-small",
    );
    expect(screen.getByRole("switch", { name: "Show badge" })).toBeInTheDocument();
  });

  it("[DSN-053] no axe violations (off, on, disabled)", async () => {
    for (const props of [
      { checked: false },
      { checked: true },
      { checked: false, disabled: true },
    ]) {
      const { container, unmount } = render(
        <Switch {...props} onCheckedChange={() => {}} label="Notifications" />,
      );
      expect(await axe(container)).toHaveNoViolations();
      unmount();
    }
  });
});
