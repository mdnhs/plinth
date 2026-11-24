import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "vitest-axe";
import { describe, expect, it, vi } from "vitest";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./index";

function DeleteDialog({ onConfirm = () => {} }: { onConfirm?: () => void }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="destructive">Delete</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader icon="delete-02">
          <DialogTitle>Delete this message?</DialogTitle>
          <DialogDescription>It will be permanently removed.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <DialogClose asChild>
            <Button variant="destructive" onClick={onConfirm}>
              Delete message
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const open = async () => {
  const user = userEvent.setup();
  render(<DeleteDialog />);
  await user.click(screen.getByRole("button", { name: "Delete" }));
  return user;
};

describe("Dialog", () => {
  it("[DSN-071] opens a modal dialog named by its title and described by its body", async () => {
    await open();
    const dialog = screen.getByRole("dialog", { name: "Delete this message?" });
    expect(dialog).toHaveAccessibleDescription("It will be permanently removed.");
    // Modal: Radix hides the rest of the page from assistive tech while the dialog is open.
    const trigger = screen.getByRole("button", { name: "Delete", hidden: true });
    expect(trigger.closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it("[DSN-069] has the Figma structure: header with icon wrap and text stack, then the actions", async () => {
    await open();
    const dialog = screen.getByRole("dialog");
    const slots = [...dialog.children].map((el) => el.getAttribute("data-slot"));
    expect(slots).toEqual(["dialog-header", "dialog-footer"]);
    const icon = dialog.querySelector('[data-slot="dialog-icon"] svg');
    expect(icon?.getAttribute("aria-hidden")).toBe("true");
    const footer = dialog.querySelector('[data-slot="dialog-footer"]')!;
    expect([...footer.querySelectorAll("button")].map((b) => b.textContent)).toEqual([
      "Cancel",
      "Delete message",
    ]);
  });

  it("[DSN-071] Escape closes it and focus returns to the trigger", async () => {
    const user = await open();
    expect(screen.getByRole("dialog")).toBeTruthy();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Delete" }));
  });

  it("[DSN-071] focus moves into the dialog and is trapped there", async () => {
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

  it("[DSN-071] locks page scroll while open and releases it on close", async () => {
    const user = await open();
    expect(document.body.hasAttribute("data-scroll-locked")).toBe(true);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(document.body.hasAttribute("data-scroll-locked")).toBe(false));
  });

  it("[DSN-071] the confirm action runs and closes the dialog", async () => {
    const onConfirm = vi.fn();
    const user = userEvent.setup();
    render(<DeleteDialog onConfirm={onConfirm} />);
    await user.click(screen.getByRole("button", { name: "Delete" }));
    await user.click(screen.getByRole("button", { name: "Delete message" }));
    expect(onConfirm).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("[DSN-071] the open dialog passes axe", async () => {
    await open();
    expect(await axe(document.body)).toHaveNoViolations();
  });
});
