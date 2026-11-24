import { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "vitest-axe";
import { describe, expect, it, vi } from "vitest";
import { Radio, RadioGroup } from "./radio";

function Group({ onChange }: { onChange?: (v: string) => void }) {
  const [value, setValue] = useState("bachelor");
  return (
    <RadioGroup
      label="Degree"
      value={value}
      onValueChange={(v) => {
        setValue(v);
        onChange?.(v);
      }}
    >
      <Radio value="bachelor" label="Bachelor" />
      <Radio value="master" label="Master" />
      <Radio value="phd" label="PhD" disabled />
    </RadioGroup>
  );
}

describe("Radio", () => {
  it("[DSN-059] is a named radiogroup of radios named by their visible labels", () => {
    render(<Group />);
    expect(screen.getByRole("radiogroup", { name: "Degree" })).toBeTruthy();
    expect(screen.getAllByRole("radio")).toHaveLength(3);
    expect(screen.getByRole("radio", { name: "Master" })).toBeTruthy();
  });

  it("[DSN-057] the radio of `value` is checked, the others are not", () => {
    render(<Group />);
    expect(screen.getByRole("radio", { name: "Bachelor" }).getAttribute("aria-checked")).toBe(
      "true",
    );
    expect(screen.getByRole("radio", { name: "Master" }).getAttribute("aria-checked")).toBe(
      "false",
    );
  });

  it("[DSN-057] click on the circle or the label selects it and reports the value", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Group onChange={onChange} />);
    await user.click(screen.getByRole("radio", { name: "Master" }));
    expect(onChange).toHaveBeenLastCalledWith("master");
    await user.click(screen.getByText("Bachelor"));
    expect(onChange).toHaveBeenLastCalledWith("bachelor");
  });

  it("[DSN-059] arrow keys move and select; a disabled radio is skipped", async () => {
    const user = userEvent.setup();
    render(<Group />);
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("radio", { name: "Bachelor" }));
    // Radix moves focus in a timeout and selects on that focus only while the arrow key is still down;
    // jsdom's instant keyup would clear it, so the key is held (a real keyboard holds it for ms).
    const checked = (name: string) =>
      screen.getByRole("radio", { name }).getAttribute("aria-checked");
    await user.keyboard("{ArrowDown>}");
    await waitFor(() => expect(checked("Master")).toBe("true"));
    await user.keyboard("{/ArrowDown}{ArrowDown>}");
    await waitFor(() => expect(checked("Bachelor")).toBe("true"));
    await user.keyboard("{/ArrowDown}");
    expect((screen.getByRole("radio", { name: "PhD" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("[DSN-058] Figma classes: 18px circle, 1.5px input stroke, primary disc with an 8px centre when checked", () => {
    render(<Group />);
    const r = screen.getByRole("radio", { name: "Bachelor" });
    for (const c of [
      "size-[18px]",
      "rounded-full",
      "data-[state=unchecked]:shadow-[inset_0_0_0_1.5px_var(--input)]",
      "data-[state=checked]:bg-primary",
      "bg-background",
      "focus-visible:ring-focus",
    ])
      expect(r.className).toContain(c);
  });

  it("[DSN-058] only the checked radio has the 8px centre dot", () => {
    const { container } = render(<Group />);
    expect(container.querySelectorAll('[data-slot="radio-dot"]')).toHaveLength(1);
    expect(container.querySelector('[data-slot="radio-dot"]')?.className).toContain("size-2");
  });

  it("[DSN-059] no axe violations", async () => {
    const { container } = render(<Group />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
