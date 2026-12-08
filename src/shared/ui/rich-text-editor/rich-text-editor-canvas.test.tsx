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
    ({
      length: 0,
      item: () => null,
      [Symbol.iterator]: [][Symbol.iterator],
    }) as unknown as DOMRectList;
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

/** The visible hint row on the empty line (the textbox's description copy is always in the DOM). */
const hintRow = () => document.querySelector<HTMLElement>('[data-slot="rich-text-slash-hint"]');
const findHintRow = () =>
  waitFor(() => {
    expect(hintRow()).not.toBeNull();
    return hintRow()!;
  });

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
    expect((await findHintRow()).textContent).toBe(HINT);
    expect(screen.getByRole("button", { name: "Insert block" }).getAttribute("aria-haspopup")).toBe(
      "menu",
    );
    act(() => {
      editor.commands.insertContent("Words");
    });
    await waitFor(() => expect(hintRow()).toBeNull());
    expect(screen.queryByRole("button", { name: "Insert block" })).toBeNull();
  });

  it('[BLG-038] "/" on an empty line opens the block menu instead of typing a slash', async () => {
    setup({ value: emptyDoc, onUploadImage: vi.fn() });
    const { box, editor } = await editorOf();
    act(() => {
      editor.commands.focus();
    });
    await findHintRow();
    fireEvent.keyDown(box, { key: "/" });
    const menu = await screen.findByRole("menu");
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((i) => i.textContent),
    ).toEqual([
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
    await findHintRow();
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
    await findHintRow();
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
    await findHintRow();
    fireEvent.keyDown(box, { key: "/" });
    const menu = await screen.findByRole("menu");
    expect(
      within(menu).getByRole("menuitem", { name: "Image" }).getAttribute("aria-disabled"),
    ).toBe("true");
  });

  it('[BLG-038] "/" inside a line with text types a slash', async () => {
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

  it("[BLG-085] has no axe violations with the hint showing", async () => {
    const { container } = setup({ value: emptyDoc });
    const { editor } = await editorOf();
    act(() => {
      editor.commands.focus();
    });
    await findHintRow();
    expect(await axe(container)).toHaveNoViolations();
  });

  async function applyLink(url: string) {
    const dialog = await screen.findByRole("dialog", { name: "Link" });
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Link URL" }), {
      target: { value: url },
    });
    // The toolbar (and the popover's trigger in it) stays while the popover holds focus.
    expect(floatingToolbar()).not.toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Apply" }));
  }

  it("[BLG-038] the Link tool opens the link popover over the selection and applies the link", async () => {
    setup();
    const { editor } = await editorOf();
    const toolbar = await selectRange(editor, 1, 6);
    fireEvent.click(within(toolbar).getByRole("button", { name: "Link" }));
    // Let the editor blur and BubbleMenu's debounced update run while focus sits in the popover.
    await new Promise((r) => setTimeout(r, 300));
    await applyLink("https://example.com/post");
    await waitFor(() => expect(editor.isActive("link")).toBe(true));
    expect(editor.getAttributes("link").href).toBe("https://example.com/post");
    expect(editor.state.doc.textBetween(1, 6)).toBe("Hello");
  });

  it("[BLG-038] Mod-K on a selection opens the same link popover and applies the link", async () => {
    setup();
    const { box, editor } = await editorOf();
    await selectRange(editor, 7, 12);
    const pageShortcut = vi.fn();
    window.addEventListener("keydown", pageShortcut);
    fireEvent.keyDown(box, { key: "k", ctrlKey: true });
    window.removeEventListener("keydown", pageShortcut);
    // A page-wide ⌘K (the admin search) does not see the editor's Mod-K.
    expect(pageShortcut).not.toHaveBeenCalled();
    await new Promise((r) => setTimeout(r, 300));
    await applyLink("/blog/other-post");
    await waitFor(() => expect(editor.isActive("link")).toBe(true));
    expect(editor.getAttributes("link").href).toBe("/blog/other-post");
  });

  it("[BLG-038] Mod-K with only a caret is left to the page (the admin ⌘K search); no link popover", async () => {
    setup();
    const { box, editor } = await editorOf();
    // The toolbar has been shown once, then the selection collapses to a caret.
    await selectRange(editor, 7, 12);
    act(() => {
      editor.chain().focus().setTextSelection(3).run();
    });
    const pageShortcut = vi.fn();
    window.addEventListener("keydown", pageShortcut);
    fireEvent.keyDown(box, { key: "k", ctrlKey: true });
    fireEvent.keyDown(box, { key: "k", metaKey: true });
    window.removeEventListener("keydown", pageShortcut);
    expect(pageShortcut).toHaveBeenCalledTimes(2);
    await new Promise((r) => setTimeout(r, 300));
    expect(screen.queryByRole("dialog", { name: "Link" })).toBeNull();
  });

  it('[BLG-038] Escape in the block menu closes it and types the "/" so a line can start with one', async () => {
    setup({ value: emptyDoc });
    const { box, editor } = await editorOf();
    act(() => {
      editor.commands.focus();
    });
    await findHintRow();
    fireEvent.keyDown(box, { key: "/" });
    const menu = await screen.findByRole("menu");
    fireEvent.keyDown(menu, { key: "Escape" });
    await waitFor(() => expect(editor.getText()).toBe("/"));
  });

  it('[BLG-038] a "/" typed as text input (Android keyboards send no key) opens the block menu', async () => {
    setup({ value: emptyDoc });
    const { editor } = await editorOf();
    act(() => {
      editor.commands.focus();
    });
    await findHintRow();
    const { from, to } = editor.state.selection;
    let handled = false;
    act(() => {
      handled = editor.view.someProp("handleTextInput", (f) =>
        f(editor.view, from, to, "/", () => editor.state.tr),
      ) as boolean;
    });
    expect(handled).toBe(true);
    expect(await screen.findByRole("menu")).toBeTruthy();
    expect(editor.getText()).toBe("");
  });

  it("[BLG-038] the textbox is described by the empty-line hint", async () => {
    setup({ value: emptyDoc });
    const { box } = await editorOf();
    expect(box).toHaveAccessibleDescription(HINT);
  });

  it('[BLG-038] a block menu opened with the "+" and closed with Escape types nothing', async () => {
    setup({ value: emptyDoc });
    const { box, editor } = await editorOf();
    act(() => {
      editor.commands.focus();
    });
    await findHintRow();
    const plus = screen.getByRole("button", { name: "Insert block" });
    fireEvent.pointerDown(plus, { button: 0, ctrlKey: false, pointerType: "mouse" });
    const menu = await screen.findByRole("menu");
    fireEvent.keyDown(menu, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(box));
    expect(editor.getText()).toBe("");
  });
});

describe("RichTextEditor canvas below lg (BLG-052: the block menu as a bottom sheet)", () => {
  beforeAll(() => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query: string) => ({
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    return () => vi.unstubAllGlobals();
  });

  it('[BLG-052] "/" on an empty line opens the block menu as a bottom sheet; a choice applies it', async () => {
    const { onChange } = setup({ value: emptyDoc, onUploadImage: vi.fn() });
    const { box, editor } = await editorOf();
    act(() => {
      editor.commands.focus();
    });
    await findHintRow();
    fireEvent.keyDown(box, { key: "/" });
    const sheet = await screen.findByRole("dialog", { name: "Insert block" });
    const menu = within(sheet).getByRole("menu", { name: "Insert block" });
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((i) => i.textContent),
    ).toEqual([
      "Heading",
      "Subheading",
      "Bullet list",
      "Numbered list",
      "Quote",
      "Code block",
      "Image",
    ]);
    expect(editor.getText()).toBe("");
    fireEvent.click(within(menu).getByRole("menuitem", { name: "Heading" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Insert block" })).toBeNull());
    await waitFor(() => expect(editor.isActive("heading", { level: 2 })).toBe(true));
    expect(onChange).toHaveBeenCalled();
    expect(editor.getText()).toBe("");
  });

  it("[BLG-052] a choice in the sheet hands the caret back at once (inside the tap), so typing right after it is kept", async () => {
    setup({ value: emptyDoc });
    const { box, editor } = await editorOf();
    act(() => {
      editor.commands.focus();
    });
    await findHintRow();
    fireEvent.keyDown(box, { key: "/" });
    const sheet = await screen.findByRole("dialog", { name: "Insert block" });
    act(() => {
      fireEvent.click(within(sheet).getByRole("menuitem", { name: "Subheading" }));
    });
    // No wait for the close animation: the editor has focus and takes the text now.
    expect(document.activeElement).toBe(box);
    expect(editor.isActive("heading", { level: 3 })).toBe(true);
    act(() => {
      editor.commands.insertContent("Typed at once");
    });
    expect(editor.getText()).toBe("Typed at once");
    expect(document.activeElement).toBe(box);
  });

  it("[BLG-052] the + opens the same sheet; arrow keys move between its rows", async () => {
    setup({ value: emptyDoc });
    const { editor } = await editorOf();
    act(() => {
      editor.commands.focus();
    });
    const row = await findHintRow();
    fireEvent.click(within(row).getByRole("button", { name: "Insert block" }));
    const sheet = await screen.findByRole("dialog", { name: "Insert block" });
    const menu = within(sheet).getByRole("menu");
    const items = within(menu).getAllByRole("menuitem");
    expect(items.at(-1)).toBeDisabled();
    act(() => items[0]!.focus());
    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(items[1]).toHaveFocus();
    fireEvent.keyDown(menu, { key: "ArrowUp" });
    fireEvent.keyDown(menu, { key: "ArrowUp" });
    // Image is disabled (no upload): the last enabled row.
    expect(items[5]).toHaveFocus();
  });

  it('[BLG-052] Escape closes the sheet and types the "/" that opened it', async () => {
    setup({ value: emptyDoc });
    const { box, editor } = await editorOf();
    act(() => {
      editor.commands.focus();
    });
    await findHintRow();
    fireEvent.keyDown(box, { key: "/" });
    const sheet = await screen.findByRole("dialog", { name: "Insert block" });
    fireEvent.keyDown(sheet, { key: "Escape" });
    await waitFor(() => expect(editor.getText()).toBe("/"));
  });
});
