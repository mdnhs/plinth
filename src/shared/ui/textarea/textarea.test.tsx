import { render, screen } from "@testing-library/react";
import { axe } from "vitest-axe";
import { describe, expect, it } from "vitest";
import { Textarea } from "./textarea";

describe("Textarea", () => {
  it("[DSN-047] the label names the multi-line field", () => {
    render(<Textarea label="Summary" />);
    const field = screen.getByRole("textbox", { name: "Summary" });
    expect(field.tagName).toBe("TEXTAREA");
  });

  it("[DSN-047] an error marks it invalid and is its description", () => {
    render(<Textarea label="Summary" error="Too long" helper="Keep it short." />);
    const field = screen.getByRole("textbox", { name: "Summary" });
    expect(field.getAttribute("aria-invalid")).toBe("true");
    expect(field).toHaveAccessibleDescription("Too long");
  });

  it("[DSN-045] shows the counter beside the label and the helper below", () => {
    render(<Textarea label="Summary" counter="118 / 180" helper="Keep it to 2 lines." />);
    expect(screen.getByText("118 / 180").getAttribute("data-slot")).toBe("textarea-counter");
    expect(screen.getByRole("textbox")).toHaveAccessibleDescription("Keep it to 2 lines.");
  });

  it("[DSN-045] Figma box: 88px minimum height, ring on focus, muted when disabled", () => {
    render(<Textarea label="Summary" />);
    const cls = screen.getByRole("textbox").className;
    expect(cls).toContain("min-h-[88px]");
    expect(cls).toContain("focus-visible:ring-focus");
    expect(cls).toContain("aria-invalid:focus-visible:ring-focus-error");
    expect(cls).toContain("disabled:bg-muted");
  });

  it("[DSN-047] no axe violations", async () => {
    const { container } = render(<Textarea label="Summary" error="Bad" disabled />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
