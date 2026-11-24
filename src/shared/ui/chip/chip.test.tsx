import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "vitest-axe";
import { describe, expect, it, vi } from "vitest";
import { Chip } from "./chip";

describe("Chip", () => {
  it("[DSN-050] without onRemove there is no button", () => {
    render(<Chip>Next.js</Chip>);
    expect(screen.getByText("Next.js")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("[DSN-050] the remove button is named after the chip and calls onRemove by mouse and keyboard", async () => {
    const onRemove = vi.fn();
    const user = userEvent.setup();
    render(<Chip onRemove={onRemove}>Next.js</Chip>);
    const button = screen.getByRole("button", { name: "Remove Next.js" });
    await user.click(button);
    expect(onRemove).toHaveBeenCalledTimes(1);
    button.focus();
    await user.keyboard("{Enter}");
    expect(onRemove).toHaveBeenCalledTimes(2);
  });

  it("[DSN-048] Figma surface: muted fill, radius sm, 10/6 padding, 14px cancel icon", () => {
    const { container } = render(<Chip onRemove={() => {}}>Next.js</Chip>);
    const chip = container.firstElementChild as HTMLElement;
    for (const c of ["bg-muted", "rounded-sm", "pl-space-2-5", "pr-space-1-5", "py-space-1"])
      expect(chip.className).toContain(c);
    expect(container.querySelector("svg")?.getAttribute("width")).toBe("14");
  });

  it("[DSN-050] keyboard focus on the remove button shows the ring; no axe violations", async () => {
    const { container } = render(<Chip onRemove={() => {}}>Next.js</Chip>);
    expect(screen.getByRole("button").className).toContain("focus-visible:ring-focus");
    expect(await axe(container)).toHaveNoViolations();
  });
});
