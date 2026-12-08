import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DeleteMessageDialog } from "../components/admin/delete-message-dialog";

describe("DeleteMessageDialog", () => {
  it("[MSG-090] the mobile sheet isolates the sender's name in <bdi>", () => {
    render(
      <DeleteMessageDialog
        open
        variant="sheet"
        name="‏مرسل"
        busy={false}
        disabled={false}
        onOpenChange={vi.fn()}
        onConfirm={vi.fn()}
        onCloseAutoFocus={vi.fn()}
      />,
    );
    const sheet = screen.getByRole("alertdialog", { name: "Delete this message?" });
    expect(sheet.querySelector("bdi")?.textContent).toBe("‏مرسل");
  });
});
