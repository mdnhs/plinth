import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "vitest-axe";
import { describe, expect, it, vi } from "vitest";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./index";

function RowActions({ onDelete = () => {} }: { onDelete?: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger>Row actions</DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem icon="pencil-edit-02">Edit</DropdownMenuItem>
        <DropdownMenuItem icon="view">View on site</DropdownMenuItem>
        <DropdownMenuItem icon="copy-01">Duplicate</DropdownMenuItem>
        <DropdownMenuItem icon="note-edit">Move to drafts</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem icon="delete-02" destructive onSelect={onDelete}>
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// hidden: true because the open (modal) menu hides the rest of the page from assistive tech.
const trigger = () => screen.getByRole("button", { name: "Row actions", hidden: true });

async function openWithKeyboard() {
  const user = userEvent.setup();
  render(<RowActions />);
  trigger().focus();
  await user.keyboard("{Enter}");
  await screen.findByRole("menu");
  return user;
}

describe("DropdownMenu", () => {
  it("[DSN-083] the trigger announces a menu popup and its expanded state", async () => {
    const user = userEvent.setup();
    render(<RowActions />);
    expect(trigger().getAttribute("aria-haspopup")).toBe("menu");
    expect(trigger().getAttribute("aria-expanded")).toBe("false");
    await user.click(trigger());
    expect(await screen.findByRole("menu")).toBeTruthy();
    expect(trigger().getAttribute("aria-expanded")).toBe("true");
  });

  it("[DSN-081] renders the Figma rows: menu items as MenuItem rows, the separator, the destructive item last", async () => {
    await openWithKeyboard();
    const menu = screen.getByRole("menu");
    const slots = [...menu.children].map((el) => el.getAttribute("data-slot"));
    expect(slots).toEqual([
      "menu-item",
      "menu-item",
      "menu-item",
      "menu-item",
      "dropdown-menu-separator",
      "menu-item",
    ]);
    const items = screen.getAllByRole("menuitem");
    expect(items.map((i) => i.textContent)).toEqual([
      "Edit",
      "View on site",
      "Duplicate",
      "Move to drafts",
      "Delete",
    ]);
    expect(items[4]!.hasAttribute("data-destructive")).toBe(true);
    expect(items[4]!.className).toMatch(/\btext-destructive\b/);
    expect(screen.getByRole("separator")).toBeTruthy();
  });

  it("[DSN-083] keyboard: Enter opens with the first item focused, arrows, Home and End move", async () => {
    const user = await openWithKeyboard();
    const items = screen.getAllByRole("menuitem");
    await waitFor(() => expect(document.activeElement).toBe(items[0]));
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(items[1]);
    await user.keyboard("{End}");
    expect(document.activeElement).toBe(items[4]);
    await user.keyboard("{Home}");
    expect(document.activeElement).toBe(items[0]);
    await user.keyboard("{ArrowUp}");
    // No loop (Radix default): ArrowUp on the first item stays there.
    expect(document.activeElement).toBe(items[0]);
  });

  it("[DSN-083] typeahead moves to the item starting with the typed letter", async () => {
    const user = await openWithKeyboard();
    await user.keyboard("m");
    expect(document.activeElement?.textContent).toBe("Move to drafts");
  });

  it("[DSN-083] Escape closes it and focus returns to the trigger", async () => {
    const user = await openWithKeyboard();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    expect(document.activeElement).toBe(trigger());
  });

  it("[DSN-083] Tab does not move focus out of the open menu", async () => {
    const user = await openWithKeyboard();
    const menu = screen.getByRole("menu");
    await user.tab();
    expect(menu.contains(document.activeElement)).toBe(true);
  });

  it("[DSN-083] selecting an item runs it, closes the menu and returns focus", async () => {
    const onDelete = vi.fn();
    const user = userEvent.setup();
    render(<RowActions onDelete={onDelete} />);
    trigger().focus();
    await user.keyboard("{Enter}");
    await screen.findByRole("menu");
    await user.keyboard("{End}{Enter}");
    expect(onDelete).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    expect(document.activeElement).toBe(trigger());
  });

  it("[DSN-083] the open menu passes axe", async () => {
    await openWithKeyboard();
    // The bare test page has no landmarks; "region" is a page-level rule (the gallery page is checked in e2e).
    expect(
      await axe(document.body, { rules: { region: { enabled: false } } }),
    ).toHaveNoViolations();
  });
});
