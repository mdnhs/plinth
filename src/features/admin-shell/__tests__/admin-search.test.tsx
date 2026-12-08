import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { AdminSearch } from "../components/admin-search";
import { RECENT_PAGES_KEY } from "../lib/recent-pages";

let pathname = "/admin/experience/42";

const options = () =>
  within(screen.getByRole("listbox"))
    .getAllByRole("option")
    .map((o) => o.getAttribute("aria-label"));

describe("AdminSearch", () => {
  beforeEach(() => {
    window.localStorage.clear();
    pathname = "/admin/experience/42";
  });

  it("[ADM-026] records the current page as a visit and lists recent pages newest first", async () => {
    window.localStorage.setItem(RECENT_PAGES_KEY, JSON.stringify(["/admin/seo", "/nope"]));
    const user = userEvent.setup();
    const { container } = render(<AdminSearch pathname={pathname} onNavigate={vi.fn()} />);
    await user.click(screen.getByRole("combobox", { name: "Search or jump to admin pages" }));
    expect(options()).toEqual(["Experience", "SEO"]);
    expect(JSON.parse(window.localStorage.getItem(RECENT_PAGES_KEY)!)).toEqual([
      "/admin/experience",
      "/admin/seo",
    ]);
    expect(container.querySelector(".psearch")).toHaveAttribute("data-theme", "inherit");
    expect(await axe(container)).toHaveNoViolations();
  });

  it("[ADM-026] typing searches every built admin page; the chips are the nav groups", async () => {
    const user = userEvent.setup();
    render(<AdminSearch pathname={pathname} onNavigate={vi.fn()} />);
    const input = screen.getByRole("combobox", { name: "Search or jump to admin pages" });
    await user.click(input);
    for (const group of ["Content", "Inbox", "Site"]) {
      expect(screen.getByRole("button", { name: `Remove ${group}` })).toBeInTheDocument();
    }
    await user.type(input, "site");
    expect(options()).toEqual(["Sections & layout", "Pages", "SEO", "Settings"]);
    await user.clear(input);
    await user.type(input, "e");
    expect(options()).toContain("Overview");
    expect(options()).toContain("Messages");
  });

  it("[ADM-027] choosing a row hands its href to the shell, which guards unsaved changes", async () => {
    const onNavigate = vi.fn();
    const user = userEvent.setup();
    render(<AdminSearch pathname={pathname} onNavigate={onNavigate} />);
    const input = screen.getByRole("combobox", { name: "Search or jump to admin pages" });
    await user.click(input);
    await user.type(input, "messages{Enter}");
    expect(onNavigate).toHaveBeenCalledWith("/admin/messages");
  });

  it("[ADM-027] removing, clearing and restoring recents updates localStorage", async () => {
    window.localStorage.setItem(RECENT_PAGES_KEY, JSON.stringify(["/admin/seo", "/admin"]));
    const user = userEvent.setup();
    render(<AdminSearch pathname={pathname} onNavigate={vi.fn()} />);
    const input = screen.getByRole("combobox", { name: "Search or jump to admin pages" });
    await user.click(input);
    await user.keyboard("{ArrowDown}{ArrowDown}{Delete}");
    const stored = () => JSON.parse(window.localStorage.getItem(RECENT_PAGES_KEY)!);
    expect(stored()).toEqual(["/admin/experience", "/admin"]);
    await user.click(screen.getByRole("button", { name: "Clear all" }));
    expect(stored()).toEqual([]);
    expect(screen.getByText("No recent pages")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Restore" }));
    expect(stored()).toEqual(["/admin/experience", "/admin"]);
  });
});
