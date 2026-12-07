import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { Editor } from "@tiptap/react";
import { axe } from "vitest-axe";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { RichTextDoc } from "@/shared/lib/rich-text/types";
import { RichTextEditor } from "./rich-text-editor";

const HINT = "Type “/” for headings, images, code blocks and callouts";

const text = (value: string): RichTextDoc => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: value }] }],
});
const emptyDoc: RichTextDoc = { type: "doc", content: [{ type: "paragraph" }] };

// jsdom has no layout: ProseMirror and the floating toolbar measure ranges, so ranges report empty boxes.
beforeAll(() => {
  const box = () => new DOMRect(0, 0, 0, 0);
  Range.prototype.getBoundingClientRect = box;
  Range.prototype.getClientRects = () =>
    ({ length: 0, item: () => null, [Symbol.iterator]: [][Symbol.iterator] }) as unknown as DOMRectList;
  document.elementFromPoint = () => null;
});

function setup(props: Partial<Parameters<typeof RichTextEditor>[0]> = {}) {
  const onChange = vi.fn();
  const utils = render(
    <RichTextEditor
      variant="canvas"
      value={text("Hello world")}
      onChange={onChange}
      label="Post body"
      emptyLineHint={HINT}
      {...props}
    />,
  );
  return { ...utils, onChange };
}

async function editorOf(name = "Post body") {
  const box = await screen.findByRole("textbox", { name });
  const editor = (box as HTMLElement & { editor: Editor }).editor;
  return { box, editor };
}

const floatingToolbar = () => screen.queryByRole("toolbar", { name: "Formatting" });

async function selectRange(editor: Editor, from: number, to: number) {
  act(() => {
    editor.chain().focus().setTextSelection({ from, to }).run();
  });
  await waitFor(() => expect(floatingToolbar()).not.toBeNull());
  return floatingToolbar()!;
}

describe("RichTextEditor canvas variant", () => {
  it("[BLG-038] has no fixed toolbar; the document is a multi-line textbox named by the label", async () => {
    const { container } = setup();
    const { box } = await editorOf();
    expect(box.getAttribute("aria-multiline")).toBe("true");
    expect(container.querySelector('[data-slot="rich-text-toolbar"]')).toBeNull();
    expect(container.querySelector('[data-slot="rich-text-box"]')).toBeNull();
    expect(floatingToolbar()).toBeNull();
  });

  it("[BLG-038] the floating toolbar shows over a non-empty selection only, with the drawn tools", async () => {
    setup();
    const { editor } = await editorOf();
    act(() => {
      editor.chain().focus().setTextSelection(3).run();
    });
    await new Promise((r) => setTimeout(r, 300));
    expect(floatingToolbar()).toBeNull();
    const toolbar = await selectRange(editor, 1, 6);
    const names = within(toolbar)
      .getAllByRole("button")
      .map((b) => b.getAttribute("aria-label"));
    expect(names).toEqual(["Heading", "Bold", "Italic", "Link", "Code", "Quote"]);
    act(() => {
      editor.chain().focus().setTextSelection(3).run();
    });
    await waitFor(() => expect(floatingToolbar()).toBeNull());
  });

  it("[BLG-038] the floating toolbar toggles report aria-pressed from the selection", async () => {
    setup();
    const { editor } = await editorOf();
    const toolbar = await selectRange(editor, 1, 6);
    const bold = within(toolbar).getByRole("button", { name: "Bold" });
    expect(bold.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(bold);
    await waitFor(() => expect(bold.getAttribute("aria-pressed")).toBe("true"));
    expect(editor.isActive("bold")).toBe(true);
    for (const name of ["Heading", "Italic", "Code", "Quote"])
      expect(within(toolbar).getByRole("button", { name }).getAttribute("aria-pressed")).toBe(
        "false",
      );
  });

  it("[BLG-038] the floating toolbar has one tab stop: Alt+F10 enters it, arrows move, Escape returns", async () => {
    setup();
    const { box, editor } = await editorOf();
    const toolbar = await selectRange(editor, 1, 6);
    const buttons = within(toolbar).getAllByRole("button");
    expect(buttons.filter((b) => b.tabIndex === 0)).toEqual([buttons[0]]);
    fireEvent.keyDown(box, { key: "F10", altKey: true });
    expect(document.activeElement).toBe(buttons[0]);
    fireEvent.keyDown(toolbar, { key: "ArrowRight" });
    expect(document.activeElement).toBe(buttons[1]);
    fireEvent.keyDown(toolbar, { key: "End" });
    expect(document.activeElement).toBe(buttons.at(-1));
    fireEvent.keyDown(toolbar, { key: "ArrowRight" });
    expect(document.activeElement).toBe(buttons[0]);
    fireEvent.keyDown(toolbar, { key: "ArrowLeft" });
    expect(document.activeElement).toBe(buttons.at(-1));
    expect(buttons.filter((b) => b.tabIndex === 0)).toEqual([buttons.at(-1)]);
    fireEvent.keyDown(toolbar, { key: "Escape" });
    await waitFor(() => expect(document.activeElement).toBe(box));
  });

  it("[BLG-038] an empty line shows the + button and the hint; a line with text does not", async () => {
    setup({ value: emptyDoc });
    const { editor } = await editorOf();
    act(() => {
      editor.commands.focus();
    });
    expect(await screen.findByText(HINT)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Insert block" }).getAttribute("aria-haspopup")).toBe(
      "menu",
    );
    act(() => {
      editor.commands.insertContent("Words");
    });
    await waitFor(() => expect(screen.queryByText(HINT)).toBeNull());
    expect(screen.queryByRole("button", { name: "Insert block" })).toBeNull();
  });

  it("[BLG-038] \"/\" on an empty line opens the block menu instead of typing a slash", async () => {
    setup({ value: emptyDoc, onUploadImage: vi.fn() });
    const { box, editor } = await editorOf();
    act(() => {
      editor.commands.focus();
    });
    await screen.findByText(HINT);
    fireEvent.keyDown(box, { key: "/" });
    const menu = await screen.findByRole("menu");
    expect(within(menu).getAllByRole("menuitem").map((i) => i.textContent)).toEqual([
      "Heading",
      "Subheading",
      "Bullet list",
      "Numbered list",
      "Quote",
      "Code block",
      "Image",
    ]);
    expect(editor.getText()).toBe("");
  });

  it("[BLG-038] Escape closes the block menu and puts the caret back in the text", async () => {
    setup({ value: emptyDoc });
    const { box, editor } = await editorOf();
    act(() => {
      editor.commands.focus();
    });
    await screen.findByText(HINT);
    fireEvent.keyDown(box, { key: "/" });
    const menu = await screen.findByRole("menu");
    fireEvent.keyDown(menu, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(box));
  });

  it("[BLG-038] a block menu choice turns the empty line into that block", async () => {
    const { onChange } = setup({ value: emptyDoc });
    const { box, editor } = await editorOf();
    act(() => {
      editor.commands.focus();
    });
    await screen.findByText(HINT);
    fireEvent.keyDown(box, { key: "/" });
    const menu = await screen.findByRole("menu");
    fireEvent.click(within(menu).getByRole("menuitem", { name: "Heading" }));
    await waitFor(() => expect(editor.isActive("heading", { level: 2 })).toBe(true));
    expect(onChange).toHaveBeenCalled();
  });

  it("[BLG-038] without onUploadImage the Image choice is disabled", async () => {
    setup({ value: emptyDoc });
    const { box, editor } = await editorOf();
    act(() => {
      editor.commands.focus();
    });
    await screen.findByText(HINT);
    fireEvent.keyDown(box, { key: "/" });
    const menu = await screen.findByRole("menu");
    expect(
      within(menu).getByRole("menuitem", { name: "Image" }).getAttribute("aria-disabled"),
    ).toBe("true");
  });

  it("[BLG-038] \"/\" inside a line with text types a slash", async () => {
    setup();
    const { box, editor } = await editorOf();
    act(() => {
      editor.chain().focus().setTextSelection(3).run();
    });
    fireEvent.keyDown(box, { key: "/" });
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("[BLG-038] pasted HTML is sanitised as in every editor (RTE-005)", async () => {
    const { onChange } = setup({ value: emptyDoc });
    const { box, editor } = await editorOf();
    act(() => {
      editor.commands.focus();
    });
    const html =
      '<script>alert(1)</script><p onclick="x()" style="color:red">Hi <b>there</b></p><iframe src="https://evil.example"></iframe><img src="https://evil.example/t.png">';
    const event = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clipboardData", {
      value: {
        types: ["text/html"],
        getData: (type: string) => (type === "text/html" ? html : ""),
      },
    });
    act(() => {
      box.dispatchEvent(event);
    });
    await waitFor(() => expect(onChange).toHaveBeenCalled());
    const stored = onChange.mock.lastCall![0] as RichTextDoc;
    expect(JSON.stringify(stored)).not.toMatch(/script|onclick|iframe|style|evil/i);
    expect(stored.content).toEqual([
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Hi " },
          { type: "text", text: "there", marks: [{ type: "bold" }] },
        ],
      },
    ]);
  });

  it("[BLG-038] has no axe violations with the hint showing", async () => {
    const { container } = setup({ value: emptyDoc });
    const { editor } = await editorOf();
    act(() => {
      editor.commands.focus();
    });
    await screen.findByText(HINT);
    expect(await axe(container)).toHaveNoViolations();
  });
});
