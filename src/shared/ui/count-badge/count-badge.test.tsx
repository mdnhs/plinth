import { render, screen } from "@testing-library/react";
import { axe } from "vitest-axe";
import { describe, expect, it } from "vitest";
import { CountBadge } from "./count-badge";

describe("CountBadge", () => {
  it("[DSN-099] brand: success-strong pill with primary-foreground Label/Badge text", () => {
    render(<CountBadge tone="brand" count={2} />);
    const el = screen.getByText("2");
    for (const c of [
      "rounded-full",
      "bg-success-strong",
      "text-primary-foreground",
      "text-label-badge",
      "px-space-1-5",
      "py-px",
      "min-w-[18px]",
    ])
      expect(el.className).toContain(c);
  });

  it("[DSN-099] neutral: muted pill with muted-foreground text", () => {
    render(<CountBadge tone="neutral" count={12} />);
    const el = screen.getByText("12");
    expect(el.className).toContain("bg-muted");
    expect(el.className).toContain("text-muted-foreground");
    expect(el.className).not.toContain("bg-success-strong");
  });

  it("[DSN-101] shows the number as given (no 99+ cap), 0 included; axe clean", async () => {
    const { container } = render(
      <>
        <CountBadge tone="brand" count={0} />
        <CountBadge tone="neutral" count={1234} />
      </>,
    );
    expect(container.textContent).toBe("01234");
    expect(await axe(container)).toHaveNoViolations();
  });
});
