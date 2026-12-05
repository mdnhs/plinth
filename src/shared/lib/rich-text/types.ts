/*
 * Stored rich text (RTE-002): Tiptap/ProseMirror JSON limited to the RTE-001 node and mark set, in the
 * canonical shape `normalizeRichText` produces (only the attributes listed here, empty content omitted).
 */
export type RichTextMark =
  | { type: "bold" }
  | { type: "italic" }
  | { type: "underline" }
  | { type: "code" }
  | { type: "link"; attrs: { href: string } };

export type RichTextText = { type: "text"; text: string; marks?: RichTextMark[] };
export type RichTextHardBreak = { type: "hardBreak" };
export type RichTextInline = RichTextText | RichTextHardBreak;

export type RichTextParagraph = { type: "paragraph"; content?: RichTextInline[] };
export type RichTextHeading = {
  type: "heading";
  attrs: { level: 2 | 3 };
  content?: RichTextInline[];
};
export type RichTextListItem = {
  type: "listItem";
  /** Always starts with a paragraph (the Tiptap list item content is `paragraph block*`). */
  content: RichTextBlock[];
};
export type RichTextBulletList = { type: "bulletList"; content: RichTextListItem[] };
export type RichTextOrderedList = {
  type: "orderedList";
  attrs: { start: number };
  content: RichTextListItem[];
};
export type RichTextBlockquote = { type: "blockquote"; content: RichTextBlock[] };
export type RichTextCodeBlock = {
  type: "codeBlock";
  attrs: { language: string | null };
  content?: RichTextText[];
};
export type RichTextImage = {
  type: "image";
  /** `src` is an upload key (`uploadKeySchema`), never a URL; `alt` is empty only when `decorative`. */
  attrs: { src: string; alt: string; width: number; height: number; decorative: boolean };
};

export type RichTextBlock =
  | RichTextParagraph
  | RichTextHeading
  | RichTextBulletList
  | RichTextOrderedList
  | RichTextBlockquote
  | RichTextCodeBlock
  | RichTextImage;

export type RichTextDoc = { type: "doc"; content: RichTextBlock[] };
