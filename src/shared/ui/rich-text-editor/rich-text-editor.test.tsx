import { act, fireEvent, render, screen } from "@testing-library/react";
import { axe } from "vitest-axe";
import { describe, expect, it, vi } from "vitest";
import type { RichTextDoc } from "@/shared/lib/rich-text/types";
import { RichTextEditor } from "./rich-text-editor";

const value: RichTextDoc = {
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: "Hello" }] }],
};

function setup(props: Partial<Parameters<typeof RichTextEditor>[0]> = {}) {
  const onChange = vi.fn();
  const utils = render(
    <>
      <p id="details-help">Shown on the detail page.</p>
      <RichTextEditor
        value={value}
        onChange={onChange}
        label="Details"
        describedBy="details-help"
        {...props}
      />
    </>,
  );
  return { ...utils, onChange };
}

describe("RichTextEditor", () => {
  it("[RTE-015] the editable region is a multi-line textbox named by the label and described", async () => {
    setup();
    const box = await screen.findByRole("textbox", { name: "Details" });
    expect(box.getAttribute("aria-multiline")).toBe("true");
    expect(box.getAttribute("contenteditable")).toBe("true");
    expect(box).toHaveAccessibleDescription("Shown on the detail page.");
  });

  it("[RTE-015] has no axe violations", async () => {
    const { container } = setup();
    await screen.findByRole("textbox", { name: "Details" });
    expect(await axe(container)).toHaveNoViolations();
  });

  it("[RTE-011] the toolbar lists the Figma tools with aria-pressed on the toggles", async () => {
    setup({ onUploadImage: vi.fn() });
    const toolbar = await screen.findByRole("toolbar", { name: "Formatting" });
    const names = [...toolbar.querySelectorAll("button")].map(
      (b) => b.getAttribute("aria-label") ?? b.textContent,
    );
    expect(names).toEqual([
      "Text style: Paragraph",
      "Bold",
      "Italic",
      "Underline",
      "Bullet list",
      "Numbered list",
      "Link",
      "Image",
      "Code",
    ]);
    for (const name of ["Bold", "Italic", "Underline", "Bullet list", "Numbered list", "Code"]) {
      expect(screen.getByRole("button", { name }).getAttribute("aria-pressed")).toBe("false");
    }
  });

  it("[RTE-011] the toolbar has one tab stop and moves focus with arrows, Home and End", async () => {
    setup({ onUploadImage: vi.fn() });
    const toolbar = await screen.findByRole("toolbar", { name: "Formatting" });
    const buttons = [...toolbar.querySelectorAll("button")];
    expect(buttons.filter((b) => b.tabIndex === 0)).toHaveLength(1);
    act(() => buttons[0]!.focus());
    fireEvent.keyDown(toolbar, { key: "ArrowRight" });
    expect(document.activeElement).toBe(buttons[1]);
    fireEvent.keyDown(toolbar, { key: "End" });
    expect(document.activeElement).toBe(buttons.at(-1));
    fireEvent.keyDown(toolbar, { key: "ArrowRight" });
    expect(document.activeElement).toBe(buttons[0]);
    fireEvent.keyDown(toolbar, { key: "ArrowLeft" });
    expect(document.activeElement).toBe(buttons.at(-1));
    fireEvent.keyDown(toolbar, { key: "Home" });
    expect(document.activeElement).toBe(buttons[0]);
    expect(buttons.filter((b) => b.tabIndex === 0)).toEqual([buttons[0]]);
  });

  it("[RTE-014] without onUploadImage the Image tool is disabled", async () => {
    setup();
    const image = await screen.findByRole("button", { name: "Image" });
    expect(image.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(image);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("[RTE-012] shows the placeholder only while the document is empty", async () => {
    setup({
      value: { type: "doc", content: [{ type: "paragraph" }] },
      placeholder: "Write the details…",
    });
    const box = await screen.findByRole("textbox", { name: "Details" });
    expect(box.getAttribute("aria-placeholder")).toBe("Write the details…");
    expect(screen.getByText("Write the details…").getAttribute("aria-hidden")).toBe("true");
  });

  it("[RTE-012] loads a stored document that needs normalizing instead of showing it empty", async () => {
    setup({
      value: {
        type: "doc",
        content: [
          {
            type: "section",
            content: [{ type: "paragraph", content: [{ type: "text", text: "Kept" }] }],
          },
          { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Title" }] },
        ],
      } as unknown as RichTextDoc,
    });
    const box = await screen.findByRole("textbox", { name: "Details" });
    expect(box.textContent).toContain("Kept");
    expect(box.querySelector("h2")?.textContent).toBe("Title");
  });
});
