import { render, screen } from "@testing-library/react";
import { axe } from "vitest-axe";
import { describe, expect, it } from "vitest";
import { Button } from "./button";

describe("Button", () => {
  it("[DSN-026] is a button with its text as the accessible name, type button by default", () => {
    render(<Button>Save</Button>);
    const b = screen.getByRole("button", { name: "Save" });
    expect(b.getAttribute("type")).toBe("button");
  });

  it("[DSN-024] variant defaults to primary and maps each variant to Figma surface classes", () => {
    const { rerender } = render(<Button>A</Button>);
    expect(screen.getByRole("button").className).toContain("bg-primary");
    rerender(<Button variant="outline">A</Button>);
    expect(screen.getByRole("button").className).toContain("border-input");
    rerender(<Button variant="ghost">A</Button>);
    expect(screen.getByRole("button").className).not.toContain("bg-primary");
    rerender(<Button variant="destructive">A</Button>);
    expect(screen.getByRole("button").className).toContain("bg-destructive");
  });

  it("[DSN-026] hover, pressed and focus-visible use the Figma tokens and the project ring", () => {
    render(<Button>A</Button>);
    const cls = screen.getByRole("button").className;
    expect(cls).toContain("hover:bg-primary-hover");
    expect(cls).toContain("active:bg-primary-pressed");
    expect(cls).toContain(
      "focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--brand)_30%,transparent)]",
    );
    expect(cls).toContain("disabled:opacity-50");
    render(<Button variant="outline">B</Button>);
    expect(screen.getByRole("button", { name: "B" }).className).toContain(
      "focus-visible:ring-focus",
    );
  });

  it("[DSN-024] leading and trailing icons are decorative 16px icons around the label", () => {
    const { container } = render(
      <Button leadingIcon="copy-01" trailingIcon="arrow-right-02">
        Go
      </Button>,
    );
    const svgs = container.querySelectorAll("svg");
    expect(svgs).toHaveLength(2);
    for (const s of svgs) expect(s.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByRole("button").textContent).toBe("Go");
  });

  it("[DSN-026] disabled is not focusable and not clickable", () => {
    render(<Button disabled>A</Button>);
    expect(screen.getByRole("button").hasAttribute("disabled")).toBe(true);
  });

  it("[DSN-026] asChild renders the child element with the button styling", () => {
    render(
      <Button asChild variant="outline">
        <a href="/x">Link</a>
      </Button>,
    );
    const a = screen.getByRole("link", { name: "Link" });
    expect(a.className).toContain("border-input");
  });

  it("[DSN-026] passes axe", async () => {
    const { container } = render(
      <div>
        <Button trailingIcon="arrow-right-02">A</Button>
        <Button variant="outline" disabled>
          B
        </Button>
        <Button variant="destructive">C</Button>
      </div>,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
