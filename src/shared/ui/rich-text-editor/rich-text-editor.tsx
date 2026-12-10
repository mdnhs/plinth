// client: Tiptap edits a contenteditable document with browser selection, keyboard and clipboard events
"use client";

import type { EditorView } from "@tiptap/pm/view";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { useEffect, useId, useRef, useState, type FocusEvent } from "react";
import { sameJson } from "@/shared/lib/rich-text/equal";
import { richTextExtensions } from "@/shared/lib/rich-text/extensions";
import { normalizeRichText } from "@/shared/lib/rich-text/normalize";
import type { RichTextDoc } from "@/shared/lib/rich-text/types";
import { richTextClassName } from "@/shared/ui/rich-text-content/rich-text-classes";
import { FloatingToolbar } from "./floating-toolbar";
import type { UploadImage } from "./image-popover";
import { isEmptyLine, SlashMenu } from "./slash-menu";
import { Toolbar } from "./toolbar";

export type RichTextEditorProps = {
  value: RichTextDoc;
  /** Called with the normalized document (RTE-002) after every change. */
  onChange(doc: RichTextDoc): void;
  /** Visible label; it names the editable region. */
  label: string;
  /** Id(s) of the element(s) describing the field. */
  describedBy?: string;
  placeholder?: string;
  /** Uploads an image (the caller's presign + process flow); without it the Image tool is disabled. */
  onUploadImage?: UploadImage;
  /** Right-hand caption of the label row (Figma "Shown on the detail page"); also describes the field. */
  hint?: string;
  /** Public base URL of the media bucket, to show inserted images. */
  mediaBaseUrl?: string | null;
  /**
   * `field` (default): the labelled form field with the fixed toolbar (RTE-011). `canvas`: the writing canvas
   * (OD-191, `98:3498`): no box and no fixed toolbar; a floating toolbar over a selection, and on an empty
   * line a "+" with `emptyLineHint` that, like typing "/", opens the block menu. The label is kept for
   * assistive technology only. Same extension set (RTE-001).
   */
  variant?: "field" | "canvas";
  /** Canvas only: the hint shown after the "+" on an empty line. */
  emptyLineHint?: string;
};

/*
 * RTE-010..RTE-015, Figma Field / Details 100:5236 (670x204): label row (Label/Small 13 `foreground`, 18 line;
 * hint Caption 12 `muted-foreground`), gap 6, then the Editor box (1px `input` border, radius md, `background`,
 * clipped): Toolbar 100:5241 and Document 100:5263 (padding 14/16/16/16, card typography of RTE-021). The
 * box shows the project focus ring while the document has focus. Load it through `index.ts` (next/dynamic,
 * ssr: false) so no Tiptap code reaches a page that does not render it.
 */
export function RichTextEditor({
  value,
  onChange,
  label,
  describedBy,
  placeholder,
  onUploadImage,
  hint,
  mediaBaseUrl,
  variant = "field",
  emptyLineHint,
}: RichTextEditorProps) {
  const canvas = variant === "canvas";
  const id = useId();
  const labelId = `${id}-label`;
  const hintId = `${id}-hint`;
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const slashHintId = `${id}-slash-hint`;
  const describedByIds = [
    describedBy,
    hint ? hintId : undefined,
    canvas && emptyLineHint ? slashHintId : undefined,
  ]
    .filter(Boolean)
    .join(" ");
  const attributes = {
    role: "textbox",
    "aria-multiline": "true",
    "aria-labelledby": labelId,
    ...(describedByIds ? { "aria-describedby": describedByIds } : {}),
    ...(placeholder ? { "aria-placeholder": placeholder } : {}),
    "data-slot": "rich-text-document",
    class: canvas
      ? `${richTextClassName("canvas")} min-h-[56px] outline-none`
      : `${richTextClassName("card")} min-h-[139px] px-space-4 pt-space-3-5 pb-space-4 outline-none`,
  };

  // Canvas keys: "/" on an empty line opens the block menu, Alt+F10 enters the floating toolbar, Mod-K opens
  // its Link tool. Created once (they read only the view, refs and a state setter). "/" is caught as a key
  // and as text input (Android keyboards send key "Unidentified"); a menu opened by "/" and closed without a
  // choice types the "/" after all, so a line can start with one.
  const [menuOpen, setMenuOpen] = useState(false);
  const [focusWithin, setFocusWithin] = useState(false);
  const floating = useRef<HTMLDivElement>(null);
  const openedBySlash = useRef(false);
  const [openBySlash] = useState(() => (view: EditorView): boolean => {
    if (!isEmptyLine(view.state)) return false;
    openedBySlash.current = true;
    setMenuOpen(true);
    return true;
  });
  const [handleTextInput] = useState(
    () =>
      (view: EditorView, _from: number, _to: number, text: string): boolean =>
        text === "/" && openBySlash(view),
  );
  const [handleKeyDown] = useState(() => (view: EditorView, event: KeyboardEvent): boolean => {
    const plain = !event.metaKey && !event.ctrlKey && !event.altKey;
    if (event.key === "/" && plain && openBySlash(view)) return true;
    const tools = floating.current;
    if (event.key === "F10" && event.altKey && tools?.isConnected) {
      tools.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus();
      return true;
    }
    const modK = event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey);
    // Only over a selection with the floating toolbar shown; with a caret ⌘K stays the page's (admin search).
    if (modK && !view.state.selection.empty && tools?.isConnected) {
      const link = tools.querySelector<HTMLButtonElement>('[aria-label="Link"]');
      // Ours, not the page's: a global ⌘K / Ctrl K (the admin search) must not take it.
      event.stopPropagation();
      link?.focus();
      link?.click();
      return true;
    }
    return false;
  });
  const editorProps = canvas ? { attributes, handleKeyDown, handleTextInput } : { attributes };

  const editor = useEditor({
    extensions: richTextExtensions({ mediaBaseUrl }),
    // A stored document that needs repair (old or hostile JSON) is loaded normalized, never shown empty.
    content: normalizeRichText(value),
    immediatelyRender: true,
    editorProps,
    onUpdate: ({ editor: e }) => onChangeRef.current(normalizeRichText(e.getJSON())),
  });

  // Label, description and placeholder can change after mount.
  const attributesKey = JSON.stringify(attributes);
  useEffect(() => {
    // The editor is null for a moment after a hot reload or a strict-mode remount.
    if (!editor) return;
    const next = JSON.parse(attributesKey);
    editor.setOptions({
      editorProps: canvas
        ? { attributes: next, handleKeyDown, handleTextInput }
        : { attributes: next },
    });
  }, [editor, attributesKey, canvas, handleKeyDown, handleTextInput]);

  // A new value from the caller (reset, load) replaces the document; our own echo does not.
  useEffect(() => {
    if (!editor) return;
    const next = normalizeRichText(value);
    if (!sameJson(normalizeRichText(editor.getJSON()), next)) {
      editor.commands.setContent(next, { emitUpdate: false });
    }
  }, [editor, value]);

  const empty = useEditorState({ editor, selector: ({ editor: e }) => e.isEmpty });

  if (canvas) {
    const onBlur = (event: FocusEvent<HTMLDivElement>) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocusWithin(false);
    };
    return (
      <div
        data-slot="rich-text-canvas"
        className="relative flex w-full flex-col"
        onFocus={() => setFocusWithin(true)}
        onBlur={onBlur}
      >
        <span id={labelId} data-slot="rich-text-label" className="sr-only">
          {label}
        </span>
        {hint ? (
          <span id={hintId} className="sr-only">
            {hint}
          </span>
        ) : null}
        {/* Describes the textbox at all times; the visible hint row on an empty line repeats it. */}
        {emptyLineHint ? (
          <span id={slashHintId} className="sr-only">
            {emptyLineHint}
          </span>
        ) : null}
        <div className="relative">
          {empty && placeholder ? (
            <p
              aria-hidden="true"
              data-slot="rich-text-placeholder"
              className="pointer-events-none absolute top-0 left-0 text-body-large text-muted-foreground"
            >
              {placeholder}
            </p>
          ) : null}
          <EditorContent editor={editor} />
          <SlashMenu
            editor={editor}
            hint={emptyLineHint}
            onUploadImage={onUploadImage}
            active={focusWithin}
            open={menuOpen}
            onOpenChange={(open) => {
              // Opened by the "+": closing it types nothing.
              if (open) openedBySlash.current = false;
              setMenuOpen(open);
            }}
            onCancel={() => {
              const typed = openedBySlash.current;
              openedBySlash.current = false;
              const chain = editor.chain().focus();
              (typed ? chain.insertContent("/") : chain).run();
            }}
          />
        </div>
        <FloatingToolbar editor={editor} toolbarRef={floating} />
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col gap-space-1-5" data-slot="rich-text-field">
      <div className="flex items-start gap-space-2" data-slot="rich-text-label-row">
        <span
          id={labelId}
          data-slot="rich-text-label"
          className="min-w-px flex-1 text-label-small leading-[18px] text-foreground"
          onClick={() => editor.commands.focus()}
        >
          {label}
        </span>
        {hint ? (
          <span
            id={hintId}
            data-slot="rich-text-hint"
            className="text-caption leading-4 whitespace-nowrap text-muted-foreground"
          >
            {hint}
          </span>
        ) : null}
      </div>
      <div
        data-slot="rich-text-box"
        className="flex w-full flex-col overflow-hidden rounded-md border border-input bg-background has-[[data-slot=rich-text-document]:focus]:ring-focus"
      >
        <Toolbar editor={editor} onUploadImage={onUploadImage} />
        <div className="relative">
          {empty && placeholder ? (
            <p
              aria-hidden="true"
              data-slot="rich-text-placeholder"
              className="pointer-events-none absolute top-space-3-5 left-space-4 text-body-small text-muted-foreground"
            >
              {placeholder}
            </p>
          ) : null}
          <EditorContent editor={editor} />
        </div>
      </div>
    </div>
  );
}
