// client: Tiptap edits a contenteditable document with browser selection, keyboard and clipboard events
"use client";

import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { useEffect, useId, useRef } from "react";
import { sameJson } from "@/shared/lib/rich-text/equal";
import { richTextExtensions } from "@/shared/lib/rich-text/extensions";
import { normalizeRichText } from "@/shared/lib/rich-text/normalize";
import type { RichTextDoc } from "@/shared/lib/rich-text/types";
import { richTextClassName } from "@/shared/ui/rich-text-content/rich-text-classes";
import type { UploadImage } from "./image-popover";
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
}: RichTextEditorProps) {
  const id = useId();
  const labelId = `${id}-label`;
  const hintId = `${id}-hint`;
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const describedByIds = [describedBy, hint ? hintId : undefined].filter(Boolean).join(" ");
  const attributes = {
    role: "textbox",
    "aria-multiline": "true",
    "aria-labelledby": labelId,
    ...(describedByIds ? { "aria-describedby": describedByIds } : {}),
    ...(placeholder ? { "aria-placeholder": placeholder } : {}),
    "data-slot": "rich-text-document",
    class: `${richTextClassName("card")} min-h-[139px] px-space-4 pt-space-3-5 pb-space-4 outline-none`,
  };

  const editor = useEditor({
    extensions: richTextExtensions({ mediaBaseUrl }),
    // A stored document that needs repair (old or hostile JSON) is loaded normalized, never shown empty.
    content: normalizeRichText(value),
    immediatelyRender: true,
    editorProps: { attributes },
    onUpdate: ({ editor: e }) => onChangeRef.current(normalizeRichText(e.getJSON())),
  });

  // Label, description and placeholder can change after mount.
  const attributesKey = JSON.stringify(attributes);
  useEffect(() => {
    editor.setOptions({ editorProps: { attributes: JSON.parse(attributesKey) } });
  }, [editor, attributesKey]);

  // A new value from the caller (reset, load) replaces the document; our own echo does not.
  useEffect(() => {
    const next = normalizeRichText(value);
    if (!sameJson(normalizeRichText(editor.getJSON()), next)) {
      editor.commands.setContent(next, { emitUpdate: false });
    }
  }, [editor, value]);

  const empty = useEditorState({ editor, selector: ({ editor: e }) => e.isEmpty });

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
