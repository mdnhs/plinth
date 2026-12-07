import {
  and,
  desc,
  eq,
  gt,
  gte,
  ilike,
  isNotNull,
  isNull,
  lt,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { contactSettings, messages } from "@/server/db/schema";
import { firstLine } from "../lib/format";
import {
  CONTACT_SETTINGS_DEFAULTS,
  topicKey,
  type ContactSettings,
  type RetentionDays,
} from "../schemas/contact-settings";
import {
  MESSAGE_LIMITS,
  type InboxCounts,
  type InboxMessage,
  type InboxMessageSummary,
  type InboxStatus,
  type MessageInput,
  type MessagePatch,
} from "../schemas/messages";
import {
  isUndefinedTable,
  versionConflict,
  type ValidationFailed,
  type VersionConflict,
} from "./errors";

type Row = typeof messages.$inferSelect;
type SettingsRow = typeof contactSettings.$inferSelect;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Executor = Db | Tx;

/** The window in which an identical submission stores nothing (MSG-003). */
export const DUPLICATE_WINDOW_MS = 10 * 60 * 1000;
/** How long a deleted message can be restored before the purge removes it (MSG-007, OD-248). */
export const RESTORE_WINDOW_MS = 10 * 60 * 1000;
/** Graphemes of the list preview line (MSG-005). */
export const FIRST_LINE_MAX = 140;

const iso = (date: Date | null) => (date ? date.toISOString() : null);

export function toSummary(row: Row): InboxMessageSummary {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    firstLine: firstLine(row.body, FIRST_LINE_MAX),
    topic: row.topic,
    status: row.status,
    unread: row.readAt === null,
    createdAt: row.createdAt.toISOString(),
    version: row.version,
  };
}

export function toMessage(row: Row): InboxMessage {
  return {
    ...toSummary(row),
    body: row.body,
    source: row.source,
    readAt: iso(row.readAt),
    doneAt: iso(row.doneAt),
  };
}

/**
 * Inserts one message (MSG-003) unless an identical one (same lower-cased email, same normalised body) arrived in
 * the last 10 minutes; answers whether it stored a row. A transaction-scoped advisory lock on the pair serialises
 * two identical submissions racing each other, so a double submit stores one row.
 */
export async function insertMessageUnlessDuplicate(
  db: Db,
  input: MessageInput,
  now: Date,
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const key = `${input.email.toLowerCase()}\n${input.body}`;
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`);
    const [duplicate] = await tx
      .select({ id: messages.id })
      .from(messages)
      .where(
        and(
          sql`lower(${messages.email}) = ${input.email.toLowerCase()}`,
          eq(messages.body, input.body),
          gt(messages.createdAt, new Date(now.getTime() - DUPLICATE_WINDOW_MS)),
        ),
      )
      .limit(1);
    if (duplicate) return false;
    await tx.insert(messages).values({
      name: input.name,
      email: input.email,
      body: input.body,
      source: input.source,
      status: "new",
      readAt: null,
      createdAt: now,
      updatedAt: now,
    });
    return true;
  });
}

/** The keyset position after one row (MSG-005): its exact `created_at` (microseconds) and id. */
type Cursor = { createdAt: string; id: string };

const CURSOR_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/u;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

export function encodeCursor(cursor: Cursor): string {
  return Buffer.from(`${cursor.createdAt}|${cursor.id}`, "utf8").toString("base64url");
}

/** The cursor, or null when it is not one `encodeCursor` produced. */
export function decodeCursor(value: string): Cursor | null {
  if (!/^[A-Za-z0-9_-]+$/u.test(value)) return null;
  const [createdAt, id, ...rest] = Buffer.from(value, "base64url").toString("utf8").split("|");
  if (rest.length > 0 || !createdAt || !id) return null;
  return CURSOR_TIME.test(createdAt) && UUID.test(id) ? { createdAt, id } : null;
}

/** `%`, `_` and `\` matched literally inside an `ILIKE` pattern (MSG-005); the value is still a bound parameter. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/gu, (char) => `\\${char}`);
}

const cursorTime = sql<string>`to_char(${messages.createdAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

/**
 * One inbox page (MSG-005): undeleted rows, newest first by `(created_at, id)`, `pageSize` per page after `cursor`;
 * `q` matches name, email, topic and body case-insensitively. The counts are computed separately.
 */
export async function selectInboxPage(
  db: Db,
  query: { status: InboxStatus; q?: string; cursor: Cursor | null },
  pageSize: number = MESSAGE_LIMITS.pageSize,
): Promise<{ items: InboxMessageSummary[]; nextCursor: string | null }> {
  const conditions: SQL[] = [isNull(messages.deletedAt)];
  if (query.status !== "all") conditions.push(eq(messages.status, query.status));
  if (query.q) {
    const pattern = `%${escapeLike(query.q)}%`;
    conditions.push(
      or(
        ilike(messages.name, pattern),
        ilike(messages.email, pattern),
        ilike(sql`coalesce(${messages.topic}, '')`, pattern),
        ilike(messages.body, pattern),
      )!,
    );
  }
  if (query.cursor) {
    conditions.push(
      sql`(${messages.createdAt}, ${messages.id}) < (${query.cursor.createdAt}::timestamptz, ${query.cursor.id}::uuid)`,
    );
  }
  const rows = await db
    .select({ row: messages, cursorTime })
    .from(messages)
    .where(and(...conditions))
    .orderBy(desc(messages.createdAt), desc(messages.id))
    .limit(pageSize + 1);
  const page = rows.slice(0, pageSize);
  const last = page[page.length - 1];
  return {
    items: page.map(({ row }) => toSummary(row)),
    nextCursor:
      rows.length > pageSize && last
        ? encodeCursor({ createdAt: last.cursorTime, id: last.row.id })
        : null,
  };
}

/** The whole inbox's counts (MSG-005): undeleted rows only, never limited by a search. */
export async function selectCounts(db: Executor): Promise<InboxCounts> {
  const [row] = await db
    .select({
      new: sql<number>`count(*) filter (where ${messages.status} = 'new')::int`,
      done: sql<number>`count(*) filter (where ${messages.status} = 'done')::int`,
      all: sql<number>`count(*)::int`,
      unread: sql<number>`count(*) filter (where ${messages.readAt} is null)::int`,
    })
    .from(messages)
    .where(isNull(messages.deletedAt));
  return row ?? { new: 0, done: 0, all: 0, unread: 0 };
}

/** One undeleted message, or null (also for a soft-deleted one, MSG-005). */
export async function selectMessage(db: Executor, id: string): Promise<Row | null> {
  const [row] = await db
    .select()
    .from(messages)
    .where(and(eq(messages.id, id), isNull(messages.deletedAt)));
  return row ?? null;
}

/** The outcome of a message write: the new row, or why nothing was written. */
export type WriteOutcome =
  { ok: true; row: Row } | { ok: false; code: "not_found" | "version_conflict" | "invalid_topic" };

/**
 * Applies a status, read or topic change (MSG-006) to an undeleted message when `version` is current, and bumps it.
 * `read` sets or clears `readAt`; `done` sets `doneAt` and, when unset, `readAt`; `new` clears `doneAt`. A topic must
 * be one of the current settings topics (stored as the settings spell it) or the message's own current topic.
 */
export async function writeMessage(
  db: Db,
  id: string,
  patch: MessagePatch,
  version: number,
  now: Date,
): Promise<WriteOutcome> {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(messages)
      .where(and(eq(messages.id, id), isNull(messages.deletedAt)))
      .for("update");
    if (!row) return { ok: false, code: "not_found" };
    if (row.version !== version) return { ok: false, code: "version_conflict" };
    let topic = row.topic;
    if (patch.topic !== undefined) {
      if (patch.topic === null) topic = null;
      else if (row.topic !== null && topicKey(row.topic) === topicKey(patch.topic))
        topic = row.topic;
      else {
        const { topics } = await readSettingsRow(tx);
        const match = topics.find((label) => topicKey(label) === topicKey(patch.topic!));
        if (!match) return { ok: false, code: "invalid_topic" };
        topic = match;
      }
    }
    let readAt = row.readAt;
    let doneAt = row.doneAt;
    let status = row.status;
    if (patch.status === "done") {
      status = "done";
      doneAt = row.status === "done" && row.doneAt ? row.doneAt : now;
      readAt ??= now;
    } else if (patch.status === "new") {
      status = "new";
      doneAt = null;
    }
    if (patch.read === true) readAt ??= now;
    else if (patch.read === false) readAt = null;
    const [updated] = await tx
      .update(messages)
      .set({ status, readAt, doneAt, topic, version: sql`${messages.version} + 1`, updatedAt: now })
      .where(eq(messages.id, id))
      .returning();
    return { ok: true, row: updated! };
  });
}

/** Marks every unread, undeleted message read in one statement (MSG-006); answers each changed id and new version. */
export async function writeAllRead(db: Db, now: Date): Promise<{ id: string; version: number }[]> {
  return db
    .update(messages)
    .set({ readAt: now, version: sql`${messages.version} + 1`, updatedAt: now })
    .where(and(isNull(messages.readAt), isNull(messages.deletedAt)))
    .returning({ id: messages.id, version: messages.version });
}

/** Hides an undeleted message (MSG-007) when `version` is current; answers why not otherwise. */
export async function softDelete(
  db: Db,
  id: string,
  version: number,
  now: Date,
): Promise<"ok" | "not_found" | "version_conflict"> {
  const [row] = await db
    .update(messages)
    .set({ deletedAt: now, version: sql`${messages.version} + 1`, updatedAt: now })
    .where(and(eq(messages.id, id), eq(messages.version, version), isNull(messages.deletedAt)))
    .returning({ id: messages.id });
  if (row) return "ok";
  return (await selectMessage(db, id)) ? "version_conflict" : "not_found";
}

/**
 * Restores a message deleted at most 10 minutes before `now` (MSG-007). Idempotent: an undeleted message is
 * returned as it is. A row deleted earlier (not yet purged) is `restore_expired`; an unknown id `not_found`.
 */
export async function restore(
  db: Db,
  id: string,
  now: Date,
): Promise<{ ok: true; row: Row } | { ok: false; code: "not_found" | "restore_expired" }> {
  const [row] = await db
    .update(messages)
    .set({ deletedAt: null, version: sql`${messages.version} + 1`, updatedAt: now })
    .where(
      and(
        eq(messages.id, id),
        isNotNull(messages.deletedAt),
        // At most 10 minutes old, the end included: the purge removes only older deletions.
        gte(messages.deletedAt, new Date(now.getTime() - RESTORE_WINDOW_MS)),
      ),
    )
    .returning();
  if (row) return { ok: true, row };
  const [current] = await db.select().from(messages).where(eq(messages.id, id));
  if (!current) return { ok: false, code: "not_found" };
  if (current.deletedAt === null) return { ok: true, row: current };
  return { ok: false, code: "restore_expired" };
}

/**
 * Hard-deletes messages soft-deleted more than 10 minutes before `now` and, when `retentionDays` is set, Done
 * messages whose `doneAt` is older than that and that were read (MSG-007, OD-247). New and unread messages are
 * never purged by retention.
 */
export async function purge(
  db: Db,
  now: Date,
  retentionDays: number | null,
): Promise<{ deleted: number; expired: number }> {
  const deleted = await db
    .delete(messages)
    .where(lt(messages.deletedAt, new Date(now.getTime() - RESTORE_WINDOW_MS)))
    .returning({ id: messages.id });
  let expired: { id: string }[] = [];
  if (retentionDays !== null) {
    expired = await db
      .delete(messages)
      .where(
        and(
          eq(messages.status, "done"),
          // A Done message the owner never read is kept until it is read (controller ruling, MSG-007).
          isNotNull(messages.readAt),
          lt(messages.doneAt, new Date(now.getTime() - retentionDays * 86_400_000)),
        ),
      )
      .returning({ id: messages.id });
  }
  return { deleted: deleted.length, expired: expired.length };
}

/** Unread, undeleted messages (MSG-059, MSG-085). */
export async function selectUnreadCount(db: Db): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(messages)
    .where(and(isNull(messages.readAt), isNull(messages.deletedAt)));
  return row?.count ?? 0;
}

/** The newest unread, undeleted message, or null (MSG-085). */
export async function selectNewestUnread(db: Db): Promise<Row | null> {
  const [row] = await db
    .select()
    .from(messages)
    .where(and(isNull(messages.readAt), isNull(messages.deletedAt)))
    .orderBy(desc(messages.createdAt), desc(messages.id))
    .limit(1);
  return row ?? null;
}

/** The `n` newest undeleted messages (MSG-085). */
export async function selectRecent(db: Db, n: number): Promise<Row[]> {
  return db
    .select()
    .from(messages)
    .where(isNull(messages.deletedAt))
    .orderBy(desc(messages.createdAt), desc(messages.id))
    .limit(n);
}

function toSettings(row: SettingsRow): ContactSettings {
  return {
    formEnabled: row.formEnabled,
    spamProtection: row.spamProtection,
    replyTimeLabel: row.replyTimeLabel,
    bookCallLabel: row.bookCallLabel,
    bookCallUrl: row.bookCallUrl,
    topics: [...(row.topics ?? [])],
    quickReplies: [...(row.quickReplies ?? [])],
    retentionDays: row.retentionDays as RetentionDays | null,
    pageVisible: row.pageVisible,
    pageTitle: row.pageTitle,
    pageIntro: row.pageIntro,
    pageBody: row.pageBody ?? null,
    pageBodyText: row.pageBodyText,
    pageMetaTitle: row.pageMetaTitle,
    pageMetaDescription: row.pageMetaDescription,
    pageIndexed: row.pageIndexed,
    pageContentUpdatedAt: iso(row.pageContentUpdatedAt),
    version: row.version,
  };
}

const defaults = (): ContactSettings => structuredClone(CONTACT_SETTINGS_DEFAULTS);

/** The settings row, or the defaults (version 0) when the row or the table is missing (MSG-002). */
export async function readSettingsRow(db: Executor): Promise<ContactSettings> {
  try {
    const [row] = await db.select().from(contactSettings).where(eq(contactSettings.id, 1));
    return row ? toSettings(row) : defaults();
  } catch (error) {
    if (isUndefinedTable(error)) return defaults();
    throw error;
  }
}

/** The column values of a settings save (MSG-008). */
export type SettingsColumns = Partial<Omit<ContactSettings, "version" | "pageContentUpdatedAt">> & {
  pageContentUpdatedAt?: Date;
};

/**
 * Writes a settings save (MSG-008) inside the caller's work: locks the row (created with the defaults on first
 * use), checks `version`, lets `merge` compute the columns from the current values (or refuse), then bumps the
 * version. Returns the stored settings.
 */
export async function writeSettings(
  db: Db,
  version: number,
  merge: (current: ContactSettings) => { ok: true; columns: SettingsColumns } | ValidationFailed,
): Promise<{ ok: true; settings: ContactSettings } | VersionConflict | ValidationFailed> {
  return db.transaction(async (tx) => {
    await tx.insert(contactSettings).values({ id: 1 }).onConflictDoNothing();
    const [locked] = await tx
      .select()
      .from(contactSettings)
      .where(eq(contactSettings.id, 1))
      .for("update");
    if (!locked || locked.version !== version) return versionConflict;
    const merged = merge(toSettings(locked));
    if (!merged.ok) return merged;
    const [row] = await tx
      .update(contactSettings)
      .set({ ...merged.columns, version: sql`${contactSettings.version} + 1` })
      .where(eq(contactSettings.id, 1))
      .returning();
    return { ok: true, settings: toSettings(row!) };
  });
}
