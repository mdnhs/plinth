import { sameJson } from "./equal";
import { isExternalHref, sanitizeHref } from "./links";
import { safeMediaBase, mediaUrl } from "./media";
import { isEmptyRichText, normalizeRichText } from "./normalize";
import type { RichTextBlock, RichTextInline, RichTextMark } from "./types";

/*
 * Server-side HTML of a stored document (RTE-020), without a DOM: a strict serializer for exactly the RTE-001
 * nodes and marks, over the normalized document only (so hostile JSON never reaches it). Every text and
 * attribute value is escaped. It produces the markup of Tiptap's own renderHTML for the same set (asserted by
 * the tests), so the editor and the page agree. (The earlier `@tiptap/html/server` path built a happy-dom
 * window per call and kept ~250 KB per render.)
 */

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ESCAPES[c]!);
const attrs = (pairs: [string, string | number][]) =>
  pairs.map(([k, v]) => ` ${k}="${escape(String(v))}"`).join("");

// Outer to inner, as ProseMirror nests them by schema rank.
const MARK_ORDER: RichTextMark["type"][] = ["link", "bold", "code", "italic", "underline"];
const MARK_TAG = { bold: "strong", italic: "em", underline: "u", code: "code" } as const;

/** The marks that give a tag, outermost first; a link with a refused href gives none. */
function renderedMarks(node: RichTextInline): RichTextMark[] {
  if (node.type !== "text") return [];
  return (node.marks ?? [])
    .filter((m) => m.type !== "link" || sanitizeHref(m.attrs.href) !== null)
    .sort((a, b) => MARK_ORDER.indexOf(a.type) - MARK_ORDER.indexOf(b.type));
}

function openTag(mark: RichTextMark): string {
  if (mark.type !== "link") return `<${MARK_TAG[mark.type]}>`;
  const href = sanitizeHref(mark.attrs.href)!;
  const extra: [string, string][] = isExternalHref(href)
    ? [
        ["target", "_blank"],
        ["rel", "noopener noreferrer"],
      ]
    : [];
  return `<a${attrs([["href", href], ...extra])}>`;
}

const closeTag = (mark: RichTextMark) => `</${mark.type === "link" ? "a" : MARK_TAG[mark.type]}>`;

/*
 * As ProseMirror's DOMSerializer does: adjacent nodes keep the outer marks they share open; from the first
 * mark that differs, the open ones are closed (innermost first) and the node's remaining marks are opened.
 */
function inline(nodes: RichTextInline[] | undefined): string {
  let html = "";
  const open: RichTextMark[] = [];
  const closeFrom = (depth: number) => {
    while (open.length > depth) html += closeTag(open.pop()!);
  };
  for (const n of nodes ?? []) {
    const marks = renderedMarks(n);
    let keep = 0;
    while (keep < open.length && keep < marks.length && sameJson(open[keep], marks[keep]))
      keep += 1;
    closeFrom(keep);
    for (const m of marks.slice(keep)) {
      html += openTag(m);
      open.push(m);
    }
    html += n.type === "hardBreak" ? "<br>" : escape(n.text);
  }
  closeFrom(0);
  return html;
}

function blocks(nodes: RichTextBlock[], base: string | null): string {
  let html = "";
  for (const n of nodes) {
    switch (n.type) {
      case "paragraph":
        html += `<p>${inline(n.content)}</p>`;
        break;
      case "heading":
        html += `<h${n.attrs.level}>${inline(n.content)}</h${n.attrs.level}>`;
        break;
      case "bulletList":
        html += `<ul>${n.content.map((li) => `<li>${blocks(li.content, base)}</li>`).join("")}</ul>`;
        break;
      case "orderedList": {
        const start = n.attrs.start === 1 ? "" : attrs([["start", n.attrs.start]]);
        html += `<ol${start}>${n.content.map((li) => `<li>${blocks(li.content, base)}</li>`).join("")}</ol>`;
        break;
      }
      case "blockquote":
        html += `<blockquote>${blocks(n.content, base)}</blockquote>`;
        break;
      case "codeBlock": {
        const lang = n.attrs.language ? attrs([["class", `language-${n.attrs.language}`]]) : "";
        html += `<pre><code${lang}>${escape(n.content?.map((t) => t.text).join("") ?? "")}</code></pre>`;
        break;
      }
      case "image": {
        const { src, alt, width, height, decorative } = n.attrs;
        const url = mediaUrl(base, src);
        if (!url) break;
        html += `<img${attrs([
          ["src", url],
          ["alt", decorative ? "" : alt],
          ["width", width],
          ["height", height],
          ["data-key", src],
          ...(decorative ? ([["data-decorative", "true"]] as [string, string][]) : []),
          ["loading", "lazy"],
          ["decoding", "async"],
        ])}>`;
        break;
      }
    }
  }
  return html;
}

type JsonNode = { type: string; content?: JsonNode[] };

/** The tree without image nodes (normalized again afterwards, which drops containers left empty). */
function withoutImages(node: JsonNode): JsonNode {
  if (!node.content) return node;
  return { ...node, content: node.content.filter((c) => c.type !== "image").map(withoutImages) };
}

/** RTE-020: HTML of a stored document; images need a safe media base URL; empty documents give "". */
export function richTextToHtml(
  doc: unknown,
  { mediaBaseUrl }: { mediaBaseUrl?: string | null } = {},
): string {
  const base = safeMediaBase(mediaBaseUrl);
  let value = normalizeRichText(doc);
  if (!base) value = normalizeRichText(withoutImages(value));
  if (isEmptyRichText(value)) return "";
  return blocks(value.content, base);
}
