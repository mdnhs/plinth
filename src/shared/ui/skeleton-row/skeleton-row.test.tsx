import { render } from "@testing-library/react";
import { axe } from "vitest-axe";
import { describe, expect, it } from "vitest";
import { SkeletonRow } from "./skeleton-row";

describe("SkeletonRow", () => {
  it("[DSN-075] renders the Figma placeholder shapes: thumb, two lines, badge and meta", () => {
    const { container } = render(<SkeletonRow />);
    const row = container.querySelector('[data-slot="skeleton-row"]');
    expect(row).not.toBeNull();
    const names = [...row!.querySelectorAll("[data-shape]")].map((el) =>
      el.getAttribute("data-shape"),
    );
    expect(names).toEqual(["thumb", "line-1", "line-2", "badge", "meta"]);
  });

  it("[DSN-077] is decorative: hidden from assistive tech, no text, not focusable", async () => {
    const { container } = render(<SkeletonRow />);
    const row = container.querySelector('[data-slot="skeleton-row"]')!;
    expect(row.getAttribute("aria-hidden")).toBe("true");
    expect(row.textContent).toBe("");
    expect(row.querySelector("[tabindex], a, button, input")).toBeNull();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("[DSN-077] is static like the Figma frame: no shimmer animation class", () => {
    const { container } = render(<SkeletonRow />);
    for (const el of container.querySelectorAll("*"))
      expect(el.getAttribute("class") ?? "").not.toMatch(/animate-|transition/);
  });
});
