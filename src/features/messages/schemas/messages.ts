import { z } from "zod";
import type { MessageSource, MessageStatus } from "@/server/db/schema";

/** Field limits (MSG-004, MSG-005; OD-242). Names and bodies count code points, emails characters. */
export const MESSAGE_LIMITS = {
  name: 80,
  emailMin: 3,
  email: 254,
  body: 2000,
  bodyLines: 50,
  search: 100,
  pageSize: 50,
  topic: 24,
} as const;

export const messageSources = ["section", "page"] as const satisfies readonly MessageSource[];
export const messageStatuses = ["new", "done"] as const satisfies readonly MessageStatus[];
export const inboxStatuses = ["new", "done", "all"] as const;
export type InboxStatus = (typeof inboxStatuses)[number];

/** The largest int4, so a version never overflows the column (MSG-030). */
export const MAX_VERSION = 2_147_483_647;

/** The drawn form errors (MSG-072), shared by the browser and the server. */
export const MESSAGE_ERRORS = {
  nameRequired: "Please tell me your name.",
  nameTooLong: `Keep your name under ${MESSAGE_LIMITS.name} characters.`,
  nameInvalid: "Please use only letters, spaces and punctuation in your name.",
  email: "Please enter a valid email address, like you@email.com.",
  bodyRequired: "Please write a short message.",
  bodyTooLong: "Keep it under 2,000 characters.",
  bodyTooManyLines: `Keep it under ${MESSAGE_LIMITS.bodyLines} lines.`,
  bodyInvalid: "Please remove special characters from your message.",
} as const;

export const codePoints = (value: string): number => [...value].length;

// C0 controls, DEL and C1 controls.
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/u;
// Bidi embeddings/overrides (U+202A..U+202E) and isolates (U+2066..U+2069).
const BIDI = /[\u202a-\u202e\u2066-\u2069]/u;
// Line and paragraph separators (and NEL, also a C1 control).
const LINE_BREAK = /[\r\n\u0085\u2028\u2029]/u;

/** NFC-normalised and trimmed (MSG-004). */
const normalise = (value: string) => value.normalize("NFC").trim();

/** A visitor's name: 1..80 code points on one line, no control or bidi override/isolate character. */
const nameSchema = z
  .string()
  .transform(normalise)
  .superRefine((value, ctx) => {
    if (value.length === 0) ctx.addIssue({ code: "custom", message: MESSAGE_ERRORS.nameRequired });
    else if (codePoints(value) > MESSAGE_LIMITS.name)
      ctx.addIssue({ code: "custom", message: MESSAGE_ERRORS.nameTooLong });
    else if (LINE_BREAK.test(value) || CONTROL.test(value) || BIDI.test(value))
      ctx.addIssue({ code: "custom", message: MESSAGE_ERRORS.nameInvalid });
  });

// Whitespace, comma, semicolon, angle brackets and quotes never appear in an accepted address (no header or
// second-recipient injection, MSG-010).
const EMAIL_FORBIDDEN = /[\s,;<>"'`]/u;

/** True when `value` (already trimmed) is an address MSG-004 accepts. */
export function isAcceptableEmail(value: string): boolean {
  if (value.length < MESSAGE_LIMITS.emailMin || value.length > MESSAGE_LIMITS.email) return false;
  if (EMAIL_FORBIDDEN.test(value) || CONTROL.test(value) || BIDI.test(value)) return false;
  const parts = value.split("@");
  if (parts.length !== 2) return false;
  const [local, domain] = parts as [string, string];
  if (!local) return false;
  const labels = domain.split(".");
  return labels.length >= 2 && labels.every((label) => label.length > 0);
}

/** An email address: trimmed, exactly one `@`, a dotted domain, the domain lower-cased (MSG-004). */
const emailSchema = z
  .string()
  .transform(normalise)
  .superRefine((value, ctx) => {
    if (!isAcceptableEmail(value)) ctx.addIssue({ code: "custom", message: MESSAGE_ERRORS.email });
  })
  .transform((value) => {
    const at = value.indexOf("@");
    return `${value.slice(0, at)}@${value.slice(at + 1).toLowerCase()}`;
  });

/**
 * The message body (MSG-004): line breaks normalised to `\n` and kept, runs of more than two blank lines collapsed to
 * two, then trimmed; 1..2000 code points and at most 50 lines; any other control or bidi override character refused.
 */
export function normaliseBody(value: string): string {
  return value
    .normalize("NFC")
    .replace(/\r\n?|[\u0085\u2028\u2029]/gu, "\n")
    .replace(/\n{4,}/g, "\n\n\n")
    .trim();
}

const bodySchema = z
  .string()
  .transform(normaliseBody)
  .superRefine((value, ctx) => {
    if (value.length === 0) ctx.addIssue({ code: "custom", message: MESSAGE_ERRORS.bodyRequired });
    else if (codePoints(value) > MESSAGE_LIMITS.body)
      ctx.addIssue({ code: "custom", message: MESSAGE_ERRORS.bodyTooLong });
    else if (value.split("\n").length > MESSAGE_LIMITS.bodyLines)
      ctx.addIssue({ code: "custom", message: MESSAGE_ERRORS.bodyTooManyLines });
    else if (CONTROL.test(value.replaceAll("\n", "")) || BIDI.test(value))
      ctx.addIssue({ code: "custom", message: MESSAGE_ERRORS.bodyInvalid });
  });

/** One submission's stored fields (MSG-004), shared by the browser form and the server. */
export const messageInputSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  body: bodySchema,
  source: z.enum(messageSources),
});
export type MessageInput = z.output<typeof messageInputSchema>;

/**
 * The public POST body (MSG-020..MSG-024): the message plus the signed timing token and the honeypot `website`.
 * Unknown keys are ignored.
 */
export const contactSubmissionSchema = messageInputSchema.extend({
  token: z.string().max(256).optional(),
  website: z.string().max(1000).optional(),
});
export type ContactSubmission = z.output<typeof contactSubmissionSchema>;

const versionSchema = z.number().int().min(1).max(MAX_VERSION);

/** A topic label as stored in the settings (MSG-006, MSG-008). */
const topicSchema = z
  .string()
  .transform(normalise)
  .refine(
    (value) => value.length > 0 && codePoints(value) <= MESSAGE_LIMITS.topic,
    "Pick one of the topics",
  );

/** An owner write to one message (MSG-006): at least one of `read`, `status`, `topic`, and the current version. */
export const messagePatchSchema = z
  .object({
    read: z.boolean().optional(),
    status: z.enum(messageStatuses).optional(),
    topic: topicSchema.nullable().optional(),
    version: versionSchema,
  })
  .strict()
  .refine(
    (patch) => patch.read !== undefined || patch.status !== undefined || patch.topic !== undefined,
    "Nothing to change",
  );
export type MessagePatchInput = z.output<typeof messagePatchSchema>;
export type MessagePatch = Omit<MessagePatchInput, "version">;

/** A delete (MSG-007): the current version. */
export const messageVersionSchema = z.object({ version: versionSchema }).strict();

/** The inbox query (MSG-005): tab, optional search (1..100 characters, trimmed) and keyset cursor. */
export const inboxQuerySchema = z.object({
  status: z.enum(inboxStatuses).default("new"),
  q: z
    .string()
    .trim()
    .max(MESSAGE_LIMITS.search)
    .optional()
    .transform((value) => (value ? value : undefined)),
  cursor: z.string().max(200).optional(),
});
export type InboxQuery = z.input<typeof inboxQuerySchema>;

/** One inbox row (MSG-005, MSG-050). */
export type InboxMessageSummary = {
  id: string;
  name: string;
  email: string;
  firstLine: string;
  topic: string | null;
  status: MessageStatus;
  unread: boolean;
  createdAt: string;
  version: number;
};

/** One message in full (MSG-005, MSG-051). */
export type InboxMessage = InboxMessageSummary & {
  body: string;
  source: MessageSource;
  readAt: string | null;
  doneAt: string | null;
};

export type InboxCounts = { new: number; done: number; all: number; unread: number };

/** One inbox page (MSG-005): counts are for the whole inbox, not the search. */
export type InboxPage = {
  items: InboxMessageSummary[];
  counts: InboxCounts;
  nextCursor: string | null;
};
