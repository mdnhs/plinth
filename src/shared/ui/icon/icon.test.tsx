import { render } from "@testing-library/react";
import { axe } from "vitest-axe";
import { describe, expect, it } from "vitest";
import { Icon } from "./icon";
import { iconNames } from "./icons";

describe("Icon", () => {
  it("[DSN-011] exposes the 45 Figma library icons plus note-01, loading-03, sun-03, moon-02 and the undrawn quote-down (50 names)", () => {
    // 48 with note-01 (the Blog empty state badge, `56:768`), loading-03 (the Let's Talk sending state, `60:391`) and
    // quote-down (Testimonials, OD-231), sun-03 and moon-02 (the navbar light/dark toggle).
    expect(iconNames).toHaveLength(50);
    expect(iconNames).toContain("note-01");
    expect(iconNames).toContain("quote-down");
    expect(iconNames).toContain("sun-03");
    expect(iconNames).toContain("moon-02");
  });

  it("[MSG-073] the sending state's loading-03 (Figma `60:391`) is in the set", () => {
    expect(iconNames).toContain("loading-03");
  });

  it("[DSN-011] every name renders an svg with stroke width 1.5", () => {
    for (const name of iconNames) {
      const { container, unmount } = render(<Icon name={name} />);
      const svg = container.querySelector("svg");
      expect(svg, name).not.toBeNull();
      const strokes = svg!.querySelectorAll("[stroke-width]");
      expect(strokes.length, name).toBeGreaterThan(0);
      for (const el of strokes) expect(el.getAttribute("stroke-width"), name).toBe("1.5");
      unmount();
    }
  });

  it.each([
    [14, 36 / 14],
    [16, 2.25],
    [18, 2],
    [20, 1.8],
    [22, 36 / 22],
    [24, 1.5],
  ] as const)(
    "[DSN-008] at size %i the stroke still renders 1.5px like Figma (stroke-width %s in the 24 viewBox)",
    (size, width) => {
      const { container } = render(<Icon name="arrow-right-02" size={size} />);
      const strokes = container.querySelectorAll("svg [stroke-width]");
      expect(strokes.length).toBeGreaterThan(0);
      for (const el of strokes) {
        const w = Number(el.getAttribute("stroke-width"));
        expect(w).toBeCloseTo(width, 6);
        // Rendered stroke = attribute x (rendered size / 24 viewBox) = 1.5px.
        expect((w * size) / 24).toBeCloseTo(1.5, 6);
      }
    },
  );

  it("[DSN-011] an unknown name is a type error", () => {
    // @ts-expect-error "not-an-icon" is not an IconName
    const node = <Icon name="not-an-icon" />;
    expect(node).toBeDefined();
  });

  it("[DSN-011] is decorative by default and labelled when label is given", () => {
    const { container, rerender } = render(<Icon name="mail-01" />);
    const svg = () => container.querySelector("svg")!;
    expect(svg().getAttribute("aria-hidden")).toBe("true");
    expect(svg().getAttribute("role")).toBeNull();
    rerender(<Icon name="mail-01" label="Email" />);
    expect(svg().getAttribute("role")).toBe("img");
    expect(svg().getAttribute("aria-label")).toBe("Email");
    expect(svg().getAttribute("aria-hidden")).toBeNull();
  });

  it("[DSN-011] size defaults to 24 and accepts 16 and 20", () => {
    const { container, rerender } = render(<Icon name="user" />);
    const svg = () => container.querySelector("svg")!;
    expect(svg().getAttribute("width")).toBe("24");
    rerender(<Icon name="user" size={16} />);
    expect(svg().getAttribute("width")).toBe("16");
    rerender(<Icon name="user" size={20} />);
    expect(svg().getAttribute("height")).toBe("20");
  });

  it("[DSN-011] passes axe, decorative and labelled", async () => {
    const { container } = render(
      <main>
        <Icon name="mail-01" />
        <Icon name="user" label="Profile" />
      </main>,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
