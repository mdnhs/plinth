import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "vitest-axe";
import { describe, expect, it, vi } from "vitest";
import { SearchField } from "./search-field";

describe("SearchField", () => {
  it("[DSN-062] is a search landmark with a named search box", () => {
    render(<SearchField value="" onChange={() => {}} placeholder="Search projects…" />);
    expect(screen.getByRole("search")).toBeTruthy();
    const box = screen.getByRole("searchbox", { name: "Search projects…" });
    expect(box.getAttribute("placeholder")).toBe("Search projects…");
  });

  it("[DSN-062] defaults to the Figma placeholder", () => {
    render(<SearchField value="" onChange={() => {}} />);
    expect(screen.getByRole("searchbox").getAttribute("placeholder")).toBe("Search…");
  });

  it("[DSN-062] is controlled: shows value and reports each change as a string", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<SearchField value="" onChange={onChange} />);
    await user.type(screen.getByRole("searchbox"), "ab");
    expect(onChange).toHaveBeenNthCalledWith(1, "a");
    expect(onChange).toHaveBeenNthCalledWith(2, "b");
  });

  it("[DSN-060] Figma field: 36px high, input border, 16px search icon, ring on keyboard focus", () => {
    const { container } = render(<SearchField value="x" onChange={() => {}} />);
    const root = screen.getByRole("search");
    for (const c of ["h-9", "border-input", "bg-background", "has-[:focus-visible]:ring-focus"])
      expect(root.className).toContain(c);
    expect((screen.getByRole("searchbox") as HTMLInputElement).value).toBe("x");
    expect(container.querySelector("svg")?.getAttribute("width")).toBe("16");
  });

  it("[DSN-062] no axe violations", async () => {
    const { container } = render(<SearchField value="" onChange={() => {}} />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
