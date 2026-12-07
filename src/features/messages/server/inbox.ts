import type { z } from "zod";
import { getDb, type Db } from "@/server/db/client";
import {
  inboxQuerySchema,
  messageInputSchema,
  messagePatchSchema,
  type InboxMessage,
  type InboxMessageSummary,
  type InboxPage,
} from "../schemas/messages";
import {
  MessagesStoreError,
  notFound,
  pgCode,
  restoreExpired,
  versionConflict,
  type NotFound,
  type RestoreExpired,
  type ValidationFailed,
  type VersionConflict,
} from "./errors";
import { purgeBestEffort } from "./purge";
import {
  decodeCursor,
  insertMessageUnlessDuplicate,
  restore,
  selectCounts,
  selectInboxPage,
  selectMessage,
  selectNewestUnread,
  selectRecent,
  selectUnreadCount,
  softDelete,
  toMessage,
  toSummary,
  writeAllRead,
  writeMessage,
} from "./queries";

/** The database and the clock (both injectable for tests). */
export type InboxDeps = { db?: Db; now?: () => Date };

const dbOf = (deps: InboxDeps) => deps.db ?? getDb();
const nowOf = (deps: InboxDeps) => (deps.now ?? (() => new Date()))();

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
/** A non-uuid id never reaches the database (MSG-030): it is simply not found. */
export const isUuid = (id: string) => UUID.test(id);

/** Validates with `schema`, or answers `validation_failed` with field paths and messages only (never the values). */
export function parseWith<S extends z.ZodType>(
  schema: S,
  value: unknown,
): { ok: true; input: z.output<S> } | ValidationFailed {
  const result = schema.safeParse(value);
  if (result.success) return { ok: true, input: result.data };
  return {
    ok: false,
    code: "validation_failed",
    issues: result.error.issues.map((issue) => ({
      path: issue.path.map((p) => (typeof p === "number" ? p : String(p))),
      message: issue.message,
    })),
  };
}

/**
 * Stores one submission (MSG-003, MSG-004) after the route's checks passed: validated and normalised by the shared
 * schema, inserted as `new` and unread unless an identical one arrived in the last 10 minutes (then nothing is
 * stored and the caller answers success all the same). Nothing public is revalidated: messages are never cached.
 * A database failure surfaces as `MessagesStoreError`, which carries no visitor text (MSG-012). A best-effort purge
 * runs afterwards (MSG-007).
 */
export async function createMessage(
  value: unknown,
  deps: InboxDeps = {},
): Promise<{ ok: true; stored: boolean } | ValidationFailed> {
  const parsed = parseWith(messageInputSchema, value);
  if (!parsed.ok) return parsed;
  const db = dbOf(deps);
  const now = nowOf(deps);
  let stored: boolean;
  try {
    stored = await insertMessageUnlessDuplicate(db, parsed.input, now);
  } catch (error) {
    throw new MessagesStoreError("insert", pgCode(error));
  }
  await purgeBestEffort(now, { db });
  return { ok: true, stored };
}

/**
 * One inbox page with the whole inbox's counts (MSG-005). A best-effort purge runs first (MSG-007), so expired rows
 * never show. An unknown cursor answers `validation_failed` at `cursor`.
 */
export async function readInbox(
  query: unknown,
  deps: InboxDeps = {},
): Promise<{ ok: true; page: InboxPage } | ValidationFailed> {
  const parsed = parseWith(inboxQuerySchema, query);
  if (!parsed.ok) return parsed;
  const cursor = parsed.input.cursor ? decodeCursor(parsed.input.cursor) : null;
  if (parsed.input.cursor && !cursor) {
    return {
      ok: false,
      code: "validation_failed",
      issues: [{ path: ["cursor"], message: "Reload the list" }],
    };
  }
  const db = dbOf(deps);
  await purgeBestEffort(nowOf(deps), { db });
  const [page, counts] = await Promise.all([
    selectInboxPage(db, { status: parsed.input.status, q: parsed.input.q, cursor }),
    selectCounts(db),
  ]);
  return { ok: true, page: { ...page, counts } };
}

/** One undeleted message (MSG-005); never marks it read (MSG-030). Unknown, deleted or non-uuid ids: `not_found`. */
export async function readMessage(
  id: string,
  deps: InboxDeps = {},
): Promise<{ ok: true; message: InboxMessage } | NotFound> {
  if (!isUuid(id)) return notFound;
  const row = await selectMessage(dbOf(deps), id);
  return row ? { ok: true, message: toMessage(row) } : notFound;
}

/**
 * A read, status or topic change (MSG-006): validated, version-checked (`version_conflict`, nothing written) and
 * version-bumped. A topic that is not one of the current settings topics (or the message's own) is refused at
 * `topic`.
 */
export async function updateMessage(
  id: string,
  patch: unknown,
  version: number,
  deps: InboxDeps = {},
): Promise<{ ok: true; message: InboxMessage } | ValidationFailed | NotFound | VersionConflict> {
  // An id that cannot exist is not found before anything is validated (MSG-030).
  if (!isUuid(id)) return notFound;
  const parsed = parseWith(messagePatchSchema, {
    ...(patch && typeof patch === "object" ? patch : {}),
    version,
  });
  if (!parsed.ok) return parsed;
  const { version: expected, ...changes } = parsed.input;
  const outcome = await writeMessage(dbOf(deps), id, changes, expected, nowOf(deps));
  if (outcome.ok) return { ok: true, message: toMessage(outcome.row) };
  if (outcome.code === "not_found") return notFound;
  if (outcome.code === "version_conflict") return versionConflict;
  return {
    ok: false,
    code: "validation_failed",
    issues: [{ path: ["topic"], message: "Pick one of the topics" }],
  };
}

/**
 * Marks every unread message read in one statement (MSG-006); idempotent. Each changed message's version moves, so
 * the answer lists the new `{ id, version }` pairs: the client updates its rows instead of holding stale versions.
 */
export async function markAllRead(
  deps: InboxDeps = {},
): Promise<{ ok: true; count: number; updated: { id: string; version: number }[] }> {
  const updated = await writeAllRead(dbOf(deps), nowOf(deps));
  return { ok: true, count: updated.length, updated };
}

/** Hides a message for the Undo window (MSG-007): it leaves every read, count and registry at once. */
export async function deleteMessage(
  id: string,
  version: number,
  deps: InboxDeps = {},
): Promise<{ ok: true } | NotFound | VersionConflict> {
  if (!isUuid(id)) return notFound;
  const outcome = await softDelete(dbOf(deps), id, version, nowOf(deps));
  if (outcome === "ok") return { ok: true };
  return outcome === "not_found" ? notFound : versionConflict;
}

/** Undoes a delete within 10 minutes (MSG-007); idempotent for a message that is not deleted. */
export async function restoreMessage(
  id: string,
  deps: InboxDeps = {},
): Promise<{ ok: true; message: InboxMessage } | NotFound | RestoreExpired> {
  if (!isUuid(id)) return notFound;
  const outcome = await restore(dbOf(deps), id, nowOf(deps));
  if (outcome.ok) return { ok: true, message: toMessage(outcome.row) };
  return outcome.code === "not_found" ? notFound : restoreExpired;
}

/** Unread, undeleted messages (MSG-059, MSG-085). */
export async function readUnreadCount(deps: InboxDeps = {}): Promise<number> {
  return selectUnreadCount(dbOf(deps));
}

/** The newest unread message (MSG-085), or null. */
export async function readNewestUnread(deps: InboxDeps = {}): Promise<InboxMessageSummary | null> {
  const row = await selectNewestUnread(dbOf(deps));
  return row ? toSummary(row) : null;
}

/** The `n` newest undeleted messages (MSG-085). */
export async function readRecentMessages(
  n: number,
  deps: InboxDeps = {},
): Promise<InboxMessageSummary[]> {
  return (await selectRecent(dbOf(deps), n)).map(toSummary);
}
