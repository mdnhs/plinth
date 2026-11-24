import { render, screen } from "@testing-library/react";
import { axe } from "vitest-axe";
import { describe, expect, it } from "vitest";
import { Input } from "./input";

describe("Input", () => {
  it("[DSN-044] the label names the field and the type defaults to text", () => {
    render(<Input label="Role" />);
    const field = screen.getByLabelText("Role");
    expect(field.tagName).toBe("INPUT");
    expect(screen.getByRole("textbox", { name: "Role" })).toBe(field);
  });

  it("[DSN-044] an error marks the field invalid and is announced as its description", () => {
    render(<Input label="Role" error="Role is required" helper="Shown on the card." />);
    const field = screen.getByRole("textbox", { name: "Role" });
    expect(field.getAttribute("aria-invalid")).toBe("true");
    expect(field).toHaveAccessibleDescription("Role is required");
    expect(screen.getByText("Role is required").getAttribute("data-slot")).toBe("input-error");
    expect(screen.queryByText("Shown on the card.")).toBeNull();
  });

  it("[DSN-044] the helper describes a valid field and there is no aria-invalid", () => {
    render(<Input label="Role" helper="Shown on the card." />);
    const field = screen.getByRole("textbox", { name: "Role" });
    expect(field.getAttribute("aria-invalid")).toBeNull();
    expect(field).toHaveAccessibleDescription("Shown on the card.");
  });

  it("[DSN-044] disabled is not focusable and passes input attributes through", () => {
    render(<Input label="Role" disabled placeholder="Your role" defaultValue="x" name="role" />);
    const field = screen.getByRole("textbox", { name: "Role" }) as HTMLInputElement;
    expect(field.disabled).toBe(true);
    expect(field.name).toBe("role");
    expect(field.placeholder).toBe("Your role");
  });

  it("[DSN-042] state classes follow Figma: input border, destructive on error, ring on focus", () => {
    const { rerender } = render(<Input label="Role" />);
    const cls = () => screen.getByRole("textbox").className;
    expect(cls()).toContain("border-input");
    expect(cls()).toContain("focus-visible:ring-focus");
    expect(cls()).toContain("disabled:bg-muted");
    rerender(<Input label="Role" error="Bad" />);
    expect(cls()).toContain("aria-invalid:border-destructive");
    expect(cls()).toContain("aria-invalid:focus-visible:ring-focus-error");
  });

  it("[DSN-044] a caller id is kept and the label points at it; no axe violations", async () => {
    const { container } = render(<Input label="Role" id="role" error="Bad" />);
    expect(screen.getByRole("textbox").id).toBe("role");
    expect(container.querySelector("label")?.getAttribute("for")).toBe("role");
    expect(await axe(container)).toHaveNoViolations();
  });

  it("[DSN-044] a persistent polite live region holds the message and exists before the error", () => {
    const { rerender, container } = render(<Input label="Role" />);
    const region = container.querySelector('[data-slot="input-message"]')!;
    expect(region.getAttribute("aria-live")).toBe("polite");
    expect(region.textContent).toBe("");
    rerender(<Input label="Role" error="Role is required" />);
    // the same node is updated, not remounted, so assistive technology announces the new text
    expect(container.querySelector('[data-slot="input-message"]')).toBe(region);
    expect(region.textContent).toBe("Role is required");
    const field = screen.getByRole("textbox", { name: "Role" });
    expect(field.getAttribute("aria-invalid")).toBe("true");
    expect(field.getAttribute("aria-describedby")).toBe(region.querySelector("p")!.id);
  });

  it("[DSN-044] the caller's aria-describedby is merged with the message id, not replaced", () => {
    render(<Input label="Role" aria-describedby="hint" error="Bad" />);
    const ids = screen.getByRole("textbox").getAttribute("aria-describedby")!.split(" ");
    expect(ids[0]).toBe("hint");
    expect(ids).toHaveLength(2);
    expect(document.getElementById(ids[1]!)?.textContent).toBe("Bad");
  });
});
