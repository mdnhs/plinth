import { render, screen } from "@testing-library/react";
import { axe } from "vitest-axe";
import { describe, expect, it } from "vitest";
import { CopiedToast } from "./copied-toast";

describe("CopiedToast", () => {
  it("[DSN-030] shows the Figma default message in a status region with a decorative check", () => {
    const { container } = render(<CopiedToast />);
    expect(screen.getByRole("status").textContent).toBe("Email copied to clipboard");
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("[DSN-030] accepts a custom message", () => {
    render(<CopiedToast message="Link copied" />);
    expect(screen.getByRole("status").textContent).toBe("Link copied");
  });

  it("[DSN-032] passes axe", async () => {
    const { container } = render(<CopiedToast />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
