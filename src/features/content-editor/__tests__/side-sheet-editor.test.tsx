import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { LeaveDialog, useUnsavedChanges } from "@/features/admin-shell/client";
import { SideSheetEditor } from "../components/side-sheet-editor";

function renderSheet(dirtyCount: number, onRequestClose = vi.fn()) {
  render(
    <>
      <SideSheetEditor
        open
        title="Edit education"
        description="Changes publish when you click Save."
        dirtyCount={dirtyCount}
        noun="entry"
        formId="test-sheet"
        onRequestClose={onRequestClose}
        footer={<button type="button">Save changes</button>}
      >
        <label>
          Degree
          <input defaultValue="BSc" />
        </label>
      </SideSheetEditor>
      <LeaveDialog />
    </>,
  );
  return onRequestClose;
}

afterEach(() => act(() => useUnsavedChanges.getState().reset()));

describe("SideSheetEditor", () => {
  it("[EDU-085] is a dialog named by its title and described by its subtitle, axe clean", async () => {
    renderSheet(0);
    const dialog = screen.getByRole("dialog", { name: "Edit education" });
    expect(dialog).toHaveAccessibleDescription("Changes publish when you click Save.");
    expect(dialog).toHaveAttribute("data-slot", "side-sheet");
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it("[EDU-038] a clean sheet closes at once from Close", async () => {
    const onClose = renderSheet(0);
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("[EDU-038] a dirty sheet asks the leave dialog with the field count before closing", async () => {
    const onClose = renderSheet(2);
    expect(useUnsavedChanges.getState().forms["test-sheet"]).toEqual({
      dirtyCount: 2,
      noun: "entry",
    });
    await userEvent.keyboard("{Escape}");
    expect(await screen.findByText("Leave without saving?")).toBeInTheDocument();
    expect(
      screen.getByText(
        "You changed 2 fields on this entry. If you leave now, those changes are lost.",
      ),
    ).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    await userEvent.click(await screen.findByRole("button", { name: "Discard changes" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });
});
