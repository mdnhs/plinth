import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "vitest-axe";
import { describe, expect, it } from "vitest";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "./index";

function MenuSheet({ side }: { side: "right" | "bottom" }) {
  return (
    <Sheet>
      <SheetTrigger>Open menu</SheetTrigger>
      <SheetContent side={side}>
        <SheetTitle>Menu</SheetTitle>
        <SheetDescription>Site sections</SheetDescription>
        <a href="#experience">Experience</a>
        <a href="#projects">Projects</a>
        <SheetClose>Close</SheetClose>
      </SheetContent>
    </Sheet>
  );
}

const open = async (side: "right" | "bottom" = "right") => {
  const user = userEvent.setup();
  render(<MenuSheet side={side} />);
  await user.click(screen.getByRole("button", { name: "Open menu" }));
  return user;
};
const trigger = () => screen.getByRole("button", { name: "Open menu", hidden: true });
const content = () => document.querySelector<HTMLElement>('[data-slot="sheet-content"]')!;

describe("Sheet", () => {
  it("[DSN-089] opens a modal dialog named by its title and described by its description", async () => {
    await open();
    const dialog = screen.getByRole("dialog", { name: "Menu" });
    expect(dialog).toHaveAccessibleDescription("Site sections");
    expect(trigger().closest('[aria-hidden="true"]')).not.toBeNull();
    expect(document.querySelector('[data-slot="sheet-overlay"]')).not.toBeNull();
  });

  it("[DSN-087] side right is the 312px right panel with a left border and Shadow/sheet", async () => {
    await open("right");
    expect(content().getAttribute("data-side")).toBe("right");
    expect(content().className).toMatch(/\bw-\[312px\]/);
    expect(content().className).toMatch(/\bborder-l\b/);
    expect(content().className).toMatch(/\bshadow-sheet\b/);
  });

  it("[DSN-087] side bottom is the bottom panel with rounded top corners and Shadow/top", async () => {
    await open("bottom");
    expect(content().getAttribute("data-side")).toBe("bottom");
    expect(content().className).toMatch(/\brounded-t-3xl\b/);
    expect(content().className).toMatch(/\bshadow-top\b/);
    expect(content().className).not.toMatch(/\bborder-l\b/);
  });

  it("[DSN-089] Escape closes it and focus returns to the trigger", async () => {
    const user = await open();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(trigger());
  });

  it("[DSN-089] focus moves into the sheet and is trapped there", async () => {
    const user = await open();
    const dialog = screen.getByRole("dialog");
    expect(dialog.contains(document.activeElement)).toBe(true);
    for (let i = 0; i < 5; i++) {
      await user.tab();
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
    await user.tab({ shift: true });
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it("[DSN-089] locks page scroll while open; the close button closes it and returns focus", async () => {
    const user = await open();
    expect(document.body.hasAttribute("data-scroll-locked")).toBe(true);
    await user.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(document.body.hasAttribute("data-scroll-locked")).toBe(false));
    expect(document.activeElement).toBe(trigger());
  });

  it("[DSN-089] the open sheet passes axe", async () => {
    await open();
    expect(await axe(document.body)).toHaveNoViolations();
  });
});
