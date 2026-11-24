import { render } from "@testing-library/react";
import { axe } from "vitest-axe";
import { describe, expect, it } from "vitest";
import { DividerHatch } from "./divider-hatch";

describe("DividerHatch", () => {
  it("[DSN-021] is decorative: aria-hidden, no role or text", () => {
    const { container } = render(<DividerHatch />);
    const root = container.firstElementChild!;
    expect(root.getAttribute("aria-hidden")).toBe("true");
    expect(root.textContent).toBe("");
  });

  it("[DSN-021] draws a 8x8 diagonal pattern with 1px border-strong lines on a muted band", () => {
    const { container } = render(<DividerHatch />);
    const root = container.firstElementChild!;
    expect(root.className).toContain("h-6");
    expect(root.className).toContain("bg-muted");
    const pattern = container.querySelector("pattern")!;
    expect(pattern.getAttribute("width")).toBe("8");
    expect(pattern.getAttribute("height")).toBe("8");
    const path = pattern.querySelector("path")!;
    expect(path.getAttribute("class")).toContain("stroke-border-strong");
    expect(path.getAttribute("stroke-width")).toBe("1.01");
  });

  it("[DSN-021] has a 1px border rule on the top and bottom rows", () => {
    const { container } = render(<DividerHatch />);
    for (const edge of ["top", "bottom"]) {
      const rule = container.querySelector(`[data-rule="${edge}"]`)!;
      expect(rule.className).toContain("h-px");
      expect(rule.className).toContain("bg-border");
    }
  });

  it("[DSN-023] passes axe", async () => {
    const { container } = render(<DividerHatch />);
    expect(await axe(container)).toHaveNoViolations();
  });

  it("[DSN-021] every divider owns its pattern id, so one inside display:none cannot break another", () => {
    const { container } = render(
      <>
        <div style={{ display: "none" }}>
          <DividerHatch />
        </div>
        <DividerHatch />
      </>,
    );
    const patterns = [...container.querySelectorAll("pattern")];
    expect(patterns).toHaveLength(2);
    const ids = patterns.map((p) => p.id);
    expect(new Set(ids).size).toBe(2);
    const rects = [...container.querySelectorAll("rect")];
    rects.forEach((rect, i) => expect(rect.getAttribute("fill")).toBe(`url(#${ids[i]})`));
    expect(ids.every((id) => id.length > 0)).toBe(true);
  });
});
