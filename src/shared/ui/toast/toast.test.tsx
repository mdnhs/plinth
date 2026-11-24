import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "vitest-axe";
import { describe, expect, it, vi } from "vitest";
import { Toast } from "./toast";

describe("Toast", () => {
  it.each([
    ["success", "status", "checkmark-circle-02"],
    ["error", "alert", "alert-circle"],
    ["info", "status", "inbox"],
  ] as const)("[DSN-066] Type=%s is a %s with the Figma icon", (type, role, icon) => {
    render(<Toast type={type} title="Experience published" description="It’s live." />);
    const el = screen.getByRole(role);
    expect(el.getAttribute("data-type")).toBe(type);
    expect(el.querySelector('[data-slot="toast-icon"]')?.getAttribute("data-toast-icon")).toBe(
      icon,
    );
    expect(el.textContent).toContain("Experience published");
    expect(el.textContent).toContain("It’s live.");
  });

  it("[DSN-066] the description, the action and the dismiss button are optional", () => {
    const { container } = render(<Toast type="info" title="Saved" />);
    expect(container.querySelector('[data-slot="toast-description"]')).toBeNull();
    expect(container.querySelector("button")).toBeNull();
  });

  it("[DSN-068] the action and the dismiss button are named buttons that call back", async () => {
    const onClick = vi.fn();
    const onDismiss = vi.fn();
    render(
      <Toast
        type="success"
        title="Message deleted"
        action={{ label: "Undo", onClick }}
        onDismiss={onDismiss}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(onClick).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole("button", { name: "Dismiss notification" }));
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it("[DSN-068] the type icon is decorative and every type passes axe", async () => {
    const { container } = render(
      <div>
        {(["success", "error", "info"] as const).map((type) => (
          <Toast
            key={type}
            type={type}
            title="Experience published"
            description="It’s live."
            action={{ label: "Undo", onClick: () => {} }}
            onDismiss={() => {}}
          />
        ))}
      </div>,
    );
    for (const svg of container.querySelectorAll("svg"))
      expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(await axe(container)).toHaveNoViolations();
  });
});
