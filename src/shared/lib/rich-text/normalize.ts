import { uploadKeySchema } from "@/shared/lib/upload-key";
import { sanitizeHref } from "./links";
import type {
  RichTextBlock,
  RichTextDoc,
  RichTextInline,
  RichTextListItem,
  RichTextMark,
  RichTextParagraph,
  RichTextText,
} from "./types";

/** Deepest block node allowed below the document (doc = 0): three nested list levels end at 7. */
export const RICH_TEXT_MAX_DEPTH = 8;

/**
 * Raw nesting below which input is still read. Deeper subtrees (hostile JSON can nest thousands of levels)
 * are dropped, so every recursion here is bounded and normalizing never overflows the stack.
 */
const RAW_NESTING_LIMIT = 64;

/** An upload key that is an image (RTE-004): never a PDF or other upload. */
export function isImageKey(value: unknown): value is string {
  return (
    uploadKeySchema.safeParse(value).success && /\.(?:jpg|png|webp|avif)$/.test(value as string)
  );
}

export const EMPTY_RICH_TEXT: RichTextDoc = { type: "doc", content: [{ type: "paragraph" }] };

type Raw = { type?: unknown; text?: unknown; attrs?: unknown; marks?: unknown; content?: unknown };

const isObject = (v: unknown): v is Raw => typeof v === "object" && v !== null && !Array.isArray(v);
const children = (n: Raw): unknown[] => (Array.isArray(n.content) ? n.content : []);
const attrsOf = (n: Raw): Record<string, unknown> =>
  isObject(n.attrs) ? (n.attrs as Record<string, unknown>) : {};

const MARK_TYPES = new Set(["bold", "italic", "underline", "code"]);
const LANGUAGE = /^[a-z0-9+#.-]{1,32}$/i;
const MAX_IMAGE_SIDE = 20_000;
const MAX_ALT = 500;

function normalizeMarks(raw: unknown): RichTextMark[] {
  if (!Array.isArray(raw)) return [];
  const out: RichTextMark[] = [];
  const seen = new Set<string>();
  for (const m of raw) {
    if (!isObject(m) || typeof m.type !== "string" || seen.has(m.type)) continue;
    if (MARK_TYPES.has(m.type)) {
      out.push({ type: m.type } as RichTextMark);
      seen.add(m.type);
    } else if (m.type === "link") {
      const href = sanitizeHref(attrsOf(m).href);
      if (href) {
        out.push({ type: "link", attrs: { href } });
        seen.add("link");
      }
    }
  }
  // Inline code excludes every other mark in the Tiptap schema (`excludes: "_"`).
  return seen.has("code") ? [{ type: "code" }] : out;
}

function textNode(text: string, marks: RichTextMark[]): RichTextText {
  return marks.length > 0 ? { type: "text", text, marks } : { type: "text", text };
}

/** Inline content: text and hard breaks; anything else is unwrapped to its text, images are dropped. */
function normalizeInline(
  nodes: unknown[],
  out: RichTextInline[] = [],
  level = 0,
): RichTextInline[] {
  if (level > RAW_NESTING_LIMIT) return out;
  for (const n of nodes) {
    if (!isObject(n)) continue;
    if (n.type === "text") {
      if (typeof n.text === "string" && n.text.length > 0)
        out.push(textNode(n.text, normalizeMarks(n.marks)));
    } else if (n.type === "hardBreak") {
      out.push({ type: "hardBreak" });
    } else if (n.type !== "image") {
      normalizeInline(children(n), out, level + 1);
    }
  }
  return out;
}

function paragraph(content: RichTextInline[]): RichTextParagraph {
  return content.length > 0 ? { type: "paragraph", content } : { type: "paragraph" };
}

function withContent<T extends { type: string }>(node: T, content: RichTextInline[]) {
  return content.length > 0 ? { ...node, content } : node;
}

function plainText(nodes: unknown[], level = 0): string {
  if (level > RAW_NESTING_LIMIT) return "";
  let s = "";
  for (const n of nodes) {
    if (!isObject(n)) continue;
    if (n.type === "text" && typeof n.text === "string") s += n.text;
    else if (n.type === "hardBreak") s += "\n";
    else s += plainText(children(n), level + 1);
  }
  return s;
}

/**
 * At most `max` UTF-16 units of a user string, trimmed, never ending in half a surrogate pair, so that
 * cutting an already cut value changes nothing.
 */
function clipText(value: string, max: number): string {
  const text = value.trim();
  if (text.length <= max) return text;
  const splitsPair = /[\uD800-\uDBFF]/.test(text[max - 1]!) && /[\uDC00-\uDFFF]/.test(text[max]!);
  return text.slice(0, splitsPair ? max - 1 : max).trimEnd();
}

function normalizeImage(n: Raw): RichTextBlock | null {
  const a = attrsOf(n);
  if (!isImageKey(a.src)) return null;
  const decorative = a.decorative === true;
  const alt = typeof a.alt === "string" ? clipText(a.alt, MAX_ALT) : "";
  if (!decorative && alt.length === 0) return null;
  const size = (v: unknown) => {
    const num = typeof v === "string" && /^\d+$/.test(v) ? Number(v) : v;
    return typeof num === "number" && Number.isInteger(num) && num > 0 && num <= MAX_IMAGE_SIDE
      ? num
      : null;
  };
  const width = size(a.width);
  const height = size(a.height);
  if (width === null || height === null) return null;
  return {
    type: "image",
    attrs: { src: a.src as string, alt: decorative ? "" : alt, width, height, decorative },
  };
}

/** Collects the text blocks of a subtree as paragraphs (used when nesting is too deep). */
function flatten(n: unknown, out: RichTextBlock[], level: number) {
  if (!isObject(n) || level > RAW_NESTING_LIMIT) return;
  if (n.type === "paragraph" || n.type === "heading" || n.type === "codeBlock") {
    const content =
      n.type === "codeBlock"
        ? normalizeInline([{ type: "text", text: plainText(children(n), level + 1) }])
        : normalizeInline(children(n), [], level + 1);
    out.push(paragraph(content));
  } else if (n.type === "image") {
    const image = normalizeImage(n);
    if (image) out.push(image);
  } else if (n.type === "text" || n.type === "hardBreak") {
    out.push(paragraph(normalizeInline([n])));
  } else {
    for (const c of children(n)) flatten(c, out, level + 1);
  }
}

function listItem(content: RichTextBlock[]): RichTextListItem {
  const first = content[0];
  if (!first) return { type: "listItem", content: [{ type: "paragraph" }] };
  if (first.type === "paragraph") return { type: "listItem", content };
  if (first.type === "heading")
    return { type: "listItem", content: [paragraph(first.content ?? []), ...content.slice(1)] };
  return { type: "listItem", content: [{ type: "paragraph" }, ...content] };
}

function normalizeList(n: Raw, depth: number, level: number): RichTextListItem[] {
  const items: RichTextListItem[] = [];
  for (const c of children(n)) {
    if (!isObject(c)) continue;
    if (c.type === "listItem")
      items.push(listItem(normalizeBlocks(children(c), depth + 2, level + 2)));
    else {
      const blocks = normalizeBlocks([c], depth + 2, level + 1);
      if (blocks.length > 0) items.push(listItem(blocks));
    }
  }
  return items;
}

/**
 * Block content at `depth` (doc children are at 1). Known blocks are rebuilt with their allowed attributes;
 * loose inline content is wrapped in a paragraph; unknown nodes are replaced by their normalized children.
 */
function normalizeBlocks(nodes: unknown[], depth: number, level: number): RichTextBlock[] {
  const out: RichTextBlock[] = [];
  if (level > RAW_NESTING_LIMIT) return out;
  let pending: unknown[] = [];
  const flush = () => {
    if (pending.length === 0) return;
    const inline = normalizeInline(pending, [], level);
    pending = [];
    if (inline.length > 0) out.push(paragraph(inline));
  };
  for (const n of nodes) {
    if (!isObject(n)) continue;
    if (n.type === "text" || n.type === "hardBreak") {
      pending.push(n);
      continue;
    }
    flush();
    switch (n.type) {
      case "paragraph":
        out.push(paragraph(normalizeInline(children(n), [], level + 1)));
        break;
      case "heading": {
        const headingLevel = attrsOf(n).level;
        const mapped = typeof headingLevel === "number" && headingLevel >= 3 ? 3 : 2;
        out.push(
          withContent(
            { type: "heading", attrs: { level: mapped } },
            normalizeInline(children(n), [], level + 1),
          ) as RichTextBlock,
        );
        break;
      }
      case "codeBlock": {
        const lang = attrsOf(n).language;
        const text = plainText(children(n), level + 1);
        const node = {
          type: "codeBlock" as const,
          attrs: { language: typeof lang === "string" && LANGUAGE.test(lang) ? lang : null },
        };
        out.push(text.length > 0 ? { ...node, content: [{ type: "text", text }] } : node);
        break;
      }
      case "image": {
        const image = normalizeImage(n);
        if (image) out.push(image);
        break;
      }
      case "bulletList":
      case "orderedList": {
        // A list needs its paragraphs two levels down; deeper than that, keep only the text.
        if (depth + 2 > RICH_TEXT_MAX_DEPTH) {
          flatten(n, out, level);
          break;
        }
        const items = normalizeList(n, depth, level);
        if (items.length === 0) break;
        if (n.type === "bulletList") out.push({ type: "bulletList", content: items });
        else {
          const start = attrsOf(n).start;
          out.push({
            type: "orderedList",
            attrs: {
              start:
                typeof start === "number" &&
                Number.isInteger(start) &&
                start >= 0 &&
                start < 100_000
                  ? start
                  : 1,
            },
            content: items,
          });
        }
        break;
      }
      case "blockquote": {
        if (depth + 1 > RICH_TEXT_MAX_DEPTH) {
          flatten(n, out, level);
          break;
        }
        const content = normalizeBlocks(children(n), depth + 1, level + 1);
        if (content.length > 0) out.push({ type: "blockquote", content });
        break;
      }
      default:
        // Unknown (or misplaced, e.g. a listItem outside a list): keep what it contains.
        for (const b of normalizeBlocks(children(n), depth, level + 1)) out.push(b);
    }
  }
  flush();
  return out;
}

/**
 * RTE-002: the stored shape of any value; applied on every save. Never throws: every recursion is bounded
 * (RAW_NESTING_LIMIT), deeper input is dropped.
 */
export function normalizeRichText(doc: unknown): RichTextDoc {
  if (!isObject(doc) || doc.type !== "doc") return structuredClone(EMPTY_RICH_TEXT);
  const content = normalizeBlocks(children(doc), 1, 1);
  return content.length > 0 ? { type: "doc", content } : structuredClone(EMPTY_RICH_TEXT);
}

/** True when the document has no visible text and no image (RTE-020). */
export function isEmptyRichText(doc: unknown): boolean {
  const { content } = normalizeRichText(doc);
  const visible = (nodes: readonly unknown[]): boolean =>
    nodes.some((n) => {
      if (!isObject(n)) return false;
      if (n.type === "image") return true;
      if (n.type === "text") return typeof n.text === "string" && n.text.trim().length > 0;
      return visible(children(n));
    });
  return !visible(content);
}
