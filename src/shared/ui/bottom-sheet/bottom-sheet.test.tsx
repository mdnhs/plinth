import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "vitest-axe";
import { describe, expect, it, vi } from "vitest";
import { Sheet, SheetTrigger } from "@/shared/ui/sheet";
import { BottomSheet, BottomSheetItem } from "./index";

function RowSheet({ onDelete = () => {}, subtitle }: { onDelete?: () => void; subtitle?: string }) {
  return (
    <Sheet>
      <SheetTrigger>Actions</SheetTrigger>
      <BottomSheet title="Software Engineer" subtitle={subtitle}>
        <BottomSheetItem icon="pencil-edit-02">Edit</BottomSheetItem>
        <BottomSheetItem icon="view">View on site</BottomSheetItem>
        <BottomSheetItem icon="copy-01">Duplicate</BottomSheetItem>
        <BottomSheetItem icon="delete-02" destructive onClick={onDelete}>
          Delete
        </BottomSheetItem>
      </BottomSheet>
    </Sheet>
  );
}

const open = async (props: Parameters<typeof RowSheet>[0] = {}) => {
  const user = userEvent.setup();
  render(<RowSheet subtitle="Kestrel Labs · Published" {...props} />);
  await user.click(screen.getByRole("button", { name: "Actions" }));
  return user;
};
const trigger = () => screen.getByRole("button", { name: "Actions", hidden: true });

describe("BottomSheet", () => {
  it("[DSN-087] has the Figma structure: grabber, title stack, then the menu rows", async () => {
    await open();
    const sheet = screen.getByRole("dialog");
    expect(sheet.getAttribute("data-side")).toBe("bottom");
    const slots = [...sheet.children].map((el) => el.getAttribute("data-slot"));
    expect(slots).toEqual([
      "bottom-sheet-grabber",
      "bottom-sheet-header",
      "menu-item",
      "menu-item",
      "menu-item",
      "menu-item",
    ]);
    expect(
      sheet.querySelector('[data-slot="bottom-sheet-grabber"]')!.getAttribute("aria-hidden"),
    ).toBe("true");
    const rows = screen.getAllByRole("button").filter((b) => sheet.contains(b));
    expect(rows.map((r) => r.textContent)).toEqual(["Edit", "View on site", "Duplicate", "Delete"]);
    expect(rows[3]!.hasAttribute("data-destructive")).toBe(true);
    expect(rows[3]!.className).toMatch(/\btext-destructive\b/);
    expect(rows[0]!.className).toMatch(/\bpy-space-3-5\b/);
  });

  it("[DSN-089] the title names the sheet and the subtitle describes it", async () => {
    await open();
    const sheet = screen.getByRole("dialog", { name: "Software Engineer" });
    expect(sheet).toHaveAccessibleDescription("Kestrel Labs · Published");
  });

  it("[DSN-089] without a subtitle there is no description", async () => {
    const user = userEvent.setup();
    render(<RowSheet />);
    await user.click(screen.getByRole("button", { name: "Actions" }));
    const sheet = screen.getByRole("dialog", { name: "Software Engineer" });
    expect(sheet.hasAttribute("aria-describedby")).toBe(false);
    expect(sheet.querySelector('[data-slot="sheet-description"]')).toBeNull();
  });

  it("[DSN-089] a row runs its action, closes the sheet and returns focus", async () => {
    const onDelete = vi.fn();
    const user = await open({ onDelete });
    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(onDelete).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(trigger());
  });

  it("[DSN-089] Escape closes it and focus returns; focus is trapped while open", async () => {
    const user = await open();
    const sheet = screen.getByRole("dialog");
    expect(sheet.contains(document.activeElement)).toBe(true);
    for (let i = 0; i < 6; i++) {
      await user.tab();
      expect(sheet.contains(document.activeElement)).toBe(true);
    }
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(trigger());
  });

  it("[DSN-089] the open sheet passes axe", async () => {
    await open();
    expect(await axe(document.body)).toHaveNoViolations();
  });
});
