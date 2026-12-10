import { z } from "zod";
import { sameJson } from "./equal";
import { normalizeRichText } from "./normalize";
import type { RichTextDoc } from "./types";

export const RICH_TEXT_MAX_CHARS = 20_000;
/** Every node counts (doc, blocks, list items, text, hard breaks, images); marks do not. */
export const RICH_TEXT_MAX_NODES = 5_000;
export const RICH_TEXT_MAX_IMAGES = 100;

/**
 * The node and image caps, checked on the raw value before anything recursive runs: an iterative walk with
 * an early exit, so 200,000 hard breaks or 10,000 nesting levels are refused in linear time.
 */
function sizeIssue(value: unknown): string | null {
  const stack: unknown[] = [value];
  let nodes = 0;
  let images = 0;
  while (stack.length > 0) {
    const node = stack.pop();
    if (typeof node !== "object" || node === null) continue;
    nodes += 1;
    if (nodes > RICH_TEXT_MAX_NODES) return `Rich text has more than ${RICH_TEXT_MAX_NODES} nodes`;
    const n = node as { type?: unknown; content?: unknown };
    if (n.type === "image" && ++images > RICH_TEXT_MAX_IMAGES)
      return `Rich text has more than ${RICH_TEXT_MAX_IMAGES} images`;
    if (Array.isArray(n.content)) for (const c of n.content) stack.push(c);
  }
  return null;
}

function textLength(node: unknown): number {
  if (typeof node !== "object" || node === null) return 0;
  const n = node as { text?: unknown; content?: unknown };
  const own = typeof n.text === "string" ? n.text.length : 0;
  return (
    own + (Array.isArray(n.content) ? n.content.reduce((s: number, c) => s + textLength(c), 0) : 0)
  );
}

/**
 * RTE-002: a stored document with at most `maxChars` characters of text (default 20,000; a blog post allows more,
 * BLG-009), 5,000 nodes and 100 images. It accepts exactly the canonical documents `normalizeRichText` produces
 * (only RTE-001 nodes, marks and attributes, depth at most 8).
 */
export function richTextDocSchemaWithLimit(maxChars: number): z.ZodType<RichTextDoc> {
  return z.custom<RichTextDoc>().superRefine((value, ctx) => {
    const tooBig = sizeIssue(value);
    if (tooBig) {
      ctx.addIssue({ code: "custom", message: tooBig });
      return;
    }
    if (!sameJson(normalizeRichText(value), value)) {
      ctx.addIssue({ code: "custom", message: "Unsupported rich text content" });
      return;
    }
    if (textLength(value) > maxChars) {
      ctx.addIssue({
        code: "custom",
        message: `Rich text is longer than ${maxChars} characters`,
      });
    }
  });
}

/** RTE-002: a stored document within the default limits. */
export const richTextDocSchema: z.ZodType<RichTextDoc> =
  richTextDocSchemaWithLimit(RICH_TEXT_MAX_CHARS);

/** The save path: size caps on the raw value, then normalize, then validate as a stored document. */
export const richTextInputSchema: z.ZodType<RichTextDoc> = z.unknown().transform((value, ctx) => {
  const tooBig = sizeIssue(value);
  if (tooBig) {
    ctx.addIssue({ code: "custom", message: tooBig });
    return z.NEVER;
  }
  const result = richTextDocSchema.safeParse(normalizeRichText(value));
  if (result.success) return result.data;
  for (const issue of result.error.issues) ctx.addIssue({ code: "custom", message: issue.message });
  return z.NEVER;
});
