import { generateHTML } from "@tiptap/html/server";
import { richTextExtensions } from "./extensions";
import { isEmptyRichText, normalizeRichText } from "./normalize";
type JsonNode = { type: string; content?: JsonNode[] };

/** The tree without image nodes (normalized again afterwards, which drops containers left empty). */
function withoutImages(node: JsonNode): JsonNode {
  if (!node.content) return node;
  return { ...node, content: node.content.filter((c) => c.type !== "image").map(withoutImages) };
}

/**
 * Server-side HTML of a stored document (RTE-020): normalized first, so hostile JSON (unknown nodes,
 * attributes, javascript: links, foreign images) never reaches the output; text is escaped by the DOM
 * serializer. Images need the media base URL; without it they are left out. Empty documents give "".
 */
export function richTextToHtml(
  doc: unknown,
  { mediaBaseUrl }: { mediaBaseUrl?: string | null } = {},
): string {
  let value = normalizeRichText(doc);
  if (!mediaBaseUrl) value = normalizeRichText(withoutImages(value));
  if (isEmptyRichText(value)) return "";
  return generateHTML(value, richTextExtensions({ mediaBaseUrl }));
}
