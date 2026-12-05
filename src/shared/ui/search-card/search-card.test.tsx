import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import {
  SearchCard,
  SearchCardTile,
  type SearchCardChip,
  type SearchCardItem,
} from "./search-card";

const tile = <SearchCardTile tone="violet" />;
const items: SearchCardItem[] = [
  { id: "overview", title: "Overview", sub: "Admin", tile },
  { id: "experience", title: "Experience", sub: "Content", tile, chipId: "content" },
  { id: "projects", title: "Projects", sub: "Content", tile, chipId: "content" },
  { id: "seo", title: "SEO", sub: "Site", tile, chipId: "site" },
];
const chips: SearchCardChip[] = [
  { id: "content", label: "Content", tone: "amber" },
  { id: "site", label: "Site", tone: "green" },
];

function setup(overrides: Partial<Parameters<typeof SearchCard>[0]> = {}) {
  const props = {
    items,
    recent: [items[1]!, items[3]!],
    chips,
    onSelect: vi.fn(),
    onRemoveRecent: vi.fn(),
    onClearRecent: vi.fn(),
    onRestoreRecent: vi.fn(),
    label: "Search or jump to admin pages",
    emptyRecentText: "No recent pages",
    noResultsText: (q: string) => `No pages match “${q}”`,
    statusText: (n: number) => `${n} page${n === 1 ? "" : "s"} found`,
    ...overrides,
  };
  const user = userEvent.setup();
  const view = render(
    <div>
      <button type="button">before</button>
      <SearchCard overlay {...props} />
      <p>outside</p>
    </div>,
  );
  const input = screen.getByRole("combobox", { name: "Search or jump to admin pages" });
  return { ...view, props, user, input };
}

const optionNames = () =>
  within(screen.getByRole("listbox"))
    .getAllByRole("option")
    .map((o) => o.getAttribute("aria-label"));

describe("SearchCard", () => {
  beforeEach(() => {
    Object.defineProperty(window.navigator, "platform", { value: "MacIntel", configurable: true });
  });

  it("[ADM-025] rests as a pill with the ⌘K hint and reserves no height in overlay mode", async () => {
    const { container, input } = setup();
    const root = container.querySelector(".psearch") as HTMLElement;
    expect(root).toHaveClass("psearch--overlay");
    expect(root.style.minHeight).toBe("");
    expect(screen.getByRole("search", { name: "Search or jump to admin pages" })).toBe(root);
    expect(root).toHaveAttribute("data-theme", "inherit");
    expect(input).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("⌘K")).toBeInTheDocument();
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("[ADM-027] opens on focus into the recent list, and typing filters every destination", async () => {
    const { input, user, container } = setup();
    await user.click(input);
    expect(input).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Recent")).toBeInTheDocument();
    expect(optionNames()).toEqual(["Experience", "SEO"]);
    expect(await axe(container)).toHaveNoViolations();

    await user.type(input, "pro");
    expect(screen.getByText("Results")).toBeInTheDocument();
    expect(optionNames()).toEqual(["Projects"]);

    await user.clear(input);
    await user.type(input, "zzz");
    expect(screen.queryAllByRole("option")).toHaveLength(0);
    expect(screen.getByText("No pages match “zzz”")).toBeInTheDocument();
  });

  it("[ADM-027] shows the empty recent state when nothing was visited", async () => {
    const { input, user } = setup({ recent: [] });
    await user.click(input);
    expect(screen.getByText("No recent pages")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Clear all" })).toBeNull();
  });

  it("[ADM-028] arrow keys move the highlight, Enter opens the highlighted row and closes the card", async () => {
    const { input, user, props } = setup();
    await user.click(input);
    await user.keyboard("{ArrowDown}");
    const first = screen.getByRole("option", { name: "Experience" });
    expect(input).toHaveAttribute("aria-activedescendant", first.id);
    expect(first).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{ArrowDown}");
    expect(input).toHaveAttribute(
      "aria-activedescendant",
      screen.getByRole("option", { name: "SEO" }).id,
    );
    await user.keyboard("{ArrowDown}");
    expect(input).toHaveAttribute("aria-activedescendant", first.id);
    await user.keyboard("{ArrowUp}");
    await user.keyboard("{Enter}");
    expect(props.onSelect).toHaveBeenCalledWith("seo");
    expect(input).toHaveAttribute("aria-expanded", "false");
  });

  it("[ADM-028] Enter with a query opens the first match; a click on a row opens it", async () => {
    const { input, user, props } = setup();
    await user.click(input);
    await user.type(input, "exp{Enter}");
    expect(props.onSelect).toHaveBeenLastCalledWith("experience");
    await user.click(input);
    await user.click(screen.getByRole("option", { name: "SEO" }));
    expect(props.onSelect).toHaveBeenLastCalledWith("seo");
  });

  it("[ADM-028] Escape clears the query first, then closes and returns focus to where ⌘K was pressed", async () => {
    const { input, user } = setup();
    const before = screen.getByRole("button", { name: "before" });
    before.focus();
    await user.keyboard("{Meta>}k{/Meta}");
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute("aria-expanded", "true");
    await user.type(input, "seo");
    await user.keyboard("{Escape}");
    expect(input).toHaveValue("");
    expect(input).toHaveAttribute("aria-expanded", "true");
    await user.keyboard("{Escape}");
    expect(input).toHaveAttribute("aria-expanded", "false");
    expect(before).toHaveFocus();
  });

  it("[ADM-028] Ctrl K toggles the card and the hint reads Ctrl K off Apple platforms", async () => {
    Object.defineProperty(window.navigator, "platform", { value: "Win32", configurable: true });
    const { input, user } = setup();
    expect(screen.getByText("Ctrl K")).toBeInTheDocument();
    await user.keyboard("{Control>}k{/Control}");
    expect(input).toHaveAttribute("aria-expanded", "true");
    await user.keyboard("{Control>}k{/Control}");
    expect(input).toHaveAttribute("aria-expanded", "false");
  });

  it("[ADM-028] a press outside closes the card", async () => {
    const { input, user } = setup();
    await user.click(input);
    await user.click(screen.getByText("outside"));
    expect(input).toHaveAttribute("aria-expanded", "false");
  });

  it("[ADM-027] the trash button and the Delete key remove a recent page; Clear all and Restore round-trip", async () => {
    const recent = [items[1]!, items[3]!];
    const { input, user, props, rerender } = setup({ recent });
    await user.click(input);
    const row = screen.getByRole("option", { name: "Experience" });
    fireEvent.pointerOver(row);
    await user.click(
      within(row.parentElement!).getByRole("button", { name: "Remove Experience", hidden: true }),
    );
    expect(props.onRemoveRecent).toHaveBeenCalledWith("experience");

    await user.keyboard("{ArrowDown}{ArrowDown}{Delete}");
    expect(props.onRemoveRecent).toHaveBeenLastCalledWith("seo");

    await user.click(screen.getByRole("button", { name: "Clear all" }));
    expect(props.onClearRecent).toHaveBeenCalled();
    rerender(
      <div>
        <button type="button">before</button>
        <SearchCard overlay {...props} recent={[]} />
        <p>outside</p>
      </div>,
    );
    await user.click(screen.getByRole("button", { name: "Restore" }));
    expect(props.onRestoreRecent).toHaveBeenCalledWith(["experience", "seo"]);
  });

  it("[ADM-026] category chips filter the list and the Categories chip restores them", async () => {
    const { input, user } = setup({ recent: items });
    await user.click(input);
    expect(
      screen.getByRole("button", { name: "Categories, 2 selected. Restore all" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Remove Content" }));
    expect(optionNames()).toEqual(["Overview", "SEO"]);
    await user.click(screen.getByRole("button", { name: /Categories, 1 selected/ }));
    expect(optionNames()).toEqual(["Overview", "Experience", "Projects", "SEO"]);
  });

  it("[ADM-028] announces the number of matches in a status region", async () => {
    const { input, user } = setup();
    await user.click(input);
    await user.type(input, "e");
    await act(async () => {});
    expect(screen.getByRole("status")).toHaveTextContent(/\d+ pages? found/);
  });
});
