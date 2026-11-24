import { render } from "@testing-library/react";
import { axe } from "vitest-axe";
import { describe, expect, it } from "vitest";
import { MenuItem } from "./index";

const row = (c: HTMLElement) => c.querySelector<HTMLElement>('[data-slot="menu-item"]')!;

describe("MenuItem", () => {
  it("[DSN-078] renders the Figma row: optional 16px icon, then the label", () => {
    const { container } = render(<MenuItem icon="pencil-edit-02">Edit</MenuItem>);
    const el = row(container);
    const [icon, label] = [...el.children];
    expect(icon?.tagName.toLowerCase()).toBe("svg");
    expect(icon?.getAttribute("width")).toBe("16");
    expect(icon?.getAttribute("aria-hidden")).toBe("true");
    expect(label?.getAttribute("data-slot")).toBe("menu-item-label");
    expect(label?.textContent).toBe("Edit");
  });

  it("[DSN-078] leaves the icon out when none is given", () => {
    const { container } = render(<MenuItem>Edit</MenuItem>);
    expect(row(container).querySelector("svg")).toBeNull();
  });

  it("[DSN-078] Destructive is a prop: data-destructive and the destructive text colour", () => {
    const { container } = render(
      <MenuItem destructive icon="delete-02">
        Delete
      </MenuItem>,
    );
    const el = row(container);
    expect(el.hasAttribute("data-destructive")).toBe(true);
    expect(el.className).toMatch(/\btext-destructive\b/);
    const plain = render(<MenuItem>Edit</MenuItem>).container;
    expect(row(plain).hasAttribute("data-destructive")).toBe(false);
    expect(row(plain).className).toMatch(/\btext-foreground\b/);
  });

  it("[DSN-078] Hover is the highlight state: hover and data-highlighted fill `muted`", () => {
    const { container } = render(<MenuItem>Edit</MenuItem>);
    const cls = row(container).className;
    expect(cls).toMatch(/hover:bg-muted/);
    expect(cls).toMatch(/data-\[highlighted\]:bg-muted/);
  });

  it("[DSN-080] passes extra props through (role, tabIndex) so a menu can drive it, and passes axe", async () => {
    const { container } = render(
      <div role="menu" aria-label="Actions">
        <MenuItem role="menuitem" tabIndex={-1} icon="view">
          View on site
        </MenuItem>
      </div>,
    );
    expect(row(container).getAttribute("role")).toBe("menuitem");
    expect(await axe(container)).toHaveNoViolations();
  });
});
