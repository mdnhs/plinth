import { normalizeRichText } from "./normalize";

type Node = { type: string; text?: string; content?: Node[] };

function collect(node: Node, parts: string[]) {
  if (node.type === "text") parts[parts.length - 1] += node.text ?? "";
  else if (node.type === "hardBreak") parts.push("");
  else if (node.type === "paragraph" || node.type === "heading" || node.type === "codeBlock") {
    parts.push("");
    for (const c of node.content ?? []) collect(c, parts);
    parts.push("");
  } else for (const c of node.content ?? []) collect(c, parts);
}

/**
 * RTE-022: the text of a document with single spaces between blocks (and for line breaks), cut at a word
 * boundary with "…" so the result is at most `max` characters. Used for `detailsText` and SEO fallbacks.
 */
export function toPlainText(doc: unknown, max: number): string {
  const parts: string[] = [""];
  for (const block of normalizeRichText(doc).content) collect(block as Node, parts);
  const text = parts.join(" ").replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  if (max <= 1) return "…".slice(0, Math.max(0, max));
  const room = text.slice(0, max - 1);
  // Cut at the last space only when the next character ends a word there too.
  const cut = text[max - 1] === " " ? room.length : room.lastIndexOf(" ");
  const head = (cut > 0 ? room.slice(0, cut) : room).trimEnd();
  return `${head}…`;
}
