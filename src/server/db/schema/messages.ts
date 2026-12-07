import { sql } from "drizzle-orm";
import { check, index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export type MessageSource = "section" | "page";
export type MessageStatus = "new" | "done";

/**
 * One message sent through the Let's Talk form (MSG-001). It holds only what the visitor typed (name, email, body),
 * where it came from and timestamps: no IP address, user agent, referrer or cookie column (OD-247, MSG-012).
 * `readAt` and `status` are independent (OD-243); `deletedAt` hides the row for the Undo window before the purge
 * removes it (MSG-007, OD-248). `version` guards every owner write (MSG-006).
 */
export const messages = pgTable(
  "messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    body: text("body").notNull(),
    source: text("source").$type<MessageSource>().notNull(),
    topic: text("topic"),
    status: text("status").$type<MessageStatus>().notNull().default("new"),
    readAt: timestamp("read_at", { withTimezone: true }),
    doneAt: timestamp("done_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    check("messages_source", sql`${table.source} in ('section', 'page')`),
    check("messages_status", sql`${table.status} in ('new', 'done')`),
    // The inbox order and its tabs (MSG-005): undeleted rows only.
    index("messages_status_created_idx")
      .on(table.status, table.createdAt.desc(), table.id)
      .where(sql`${table.deletedAt} is null`),
    // The purge of soft-deleted rows (MSG-007).
    index("messages_deleted_at_idx")
      .on(table.deletedAt)
      .where(sql`${table.deletedAt} is not null`),
  ],
);
