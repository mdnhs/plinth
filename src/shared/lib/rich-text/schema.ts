import { z } from "zod";
import { sameJson } from "./equal";
import { normalizeRichText } from "./normalize";
import type { RichTextDoc } from "./types";

export const RICH_TEXT_MAX_CHARS = 20_000;

function textLength(node: unknown): number {
  if (typeof node !== "object" || node === null) return 0;
  const n = node as { text?: unknown; content?: unknown };
  const own = typeof n.text === "string" ? n.text.length : 0;
  return (
    own + (Array.isArray(n.content) ? n.content.reduce((s: number, c) => s + textLength(c), 0) : 0)
  );
}

/**
 * RTE-002: a stored document. It accepts exactly the canonical documents `normalizeRichText` produces (only
 * RTE-001 nodes, marks and attributes, depth at most 8), with at most 20,000 characters of text.
 */
export const richTextDocSchema: z.ZodType<RichTextDoc> = z
  .custom<RichTextDoc>()
  .superRefine((value, ctx) => {
    if (!sameJson(normalizeRichText(value), value)) {
      ctx.addIssue({ code: "custom", message: "Unsupported rich text content" });
      return;
    }
    if (textLength(value) > RICH_TEXT_MAX_CHARS) {
      ctx.addIssue({
        code: "custom",
        message: `Rich text is longer than ${RICH_TEXT_MAX_CHARS} characters`,
      });
    }
  });

/** The save path: any value is normalized first, then validated (length) as a stored document. */
export const richTextInputSchema: z.ZodType<RichTextDoc> = z.unknown().transform((value, ctx) => {
  const result = richTextDocSchema.safeParse(normalizeRichText(value));
  if (result.success) return result.data;
  for (const issue of result.error.issues) ctx.addIssue({ code: "custom", message: issue.message });
  return z.NEVER;
});
