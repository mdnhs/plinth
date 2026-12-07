import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useUnsavedChanges } from "@/features/admin-shell/client";
import { TechnologyForm } from "../components/admin/technology-form";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  usePathname: () => "/admin/stack",
  useSearchParams: () => new URLSearchParams(),
}));

const GROUP = "00000000-0000-4000-8000-000000000001";

function renderForm() {
  return render(
    <TechnologyForm
      value={{ name: "React", groupId: GROUP, monogram: "", logoKey: null, visible: true }}
      onChange={vi.fn()}
      onBlurField={vi.fn()}
      errors={{}}
      groups={[{ id: GROUP, name: "Frontend" }]}
      logo={{
        logoUrl: null,
        fileName: null,
        uploading: false,
        error: null,
        disabled: true,
        storageMissing: true,
        onPick: vi.fn(),
        onRemove: vi.fn(),
      }}
    />,
  );
}

describe("TechnologyForm Configure Storage link", () => {
  let confirmLeave: ReturnType<typeof vi.fn<() => Promise<boolean>>>;
  beforeEach(() => {
    useUnsavedChanges.getState().reset();
    // A dirty sheet: one changed field.
    useUnsavedChanges.getState().register("tech-sheet", { dirtyCount: 1, noun: "technology" });
    confirmLeave = vi.fn<() => Promise<boolean>>(() => Promise.resolve(false));
    useUnsavedChanges.setState({ confirmLeave });
    push.mockReset();
  });
  afterEach(() => useUnsavedChanges.getState().reset());

  it("[TEC-043] a Ctrl, Cmd, Shift or middle-button click on a dirty sheet is not intercepted; a plain click asks the leave dialog", () => {
    renderForm();
    const link = screen.getByRole("link", { name: "Configure Storage" });
    for (const modifier of [
      { ctrlKey: true },
      { metaKey: true },
      { shiftKey: true },
      // A real middle click raises `auxclick`, which never reaches the handler; a synthetic `click` with
      // button 1 is not intercepted either.
      { button: 1 },
    ]) {
      // `fireEvent` answers false when the default was prevented.
      expect(fireEvent.click(link, modifier), JSON.stringify(modifier)).toBe(true);
    }
    expect(confirmLeave).not.toHaveBeenCalled();
    expect(fireEvent.click(link)).toBe(false);
    expect(confirmLeave).toHaveBeenCalledTimes(1);
    expect(push).not.toHaveBeenCalled();
  });
});
