import { sql } from "drizzle-orm";
import { check, integer, jsonb, pgTable, smallint, text, timestamp } from "drizzle-orm/pg-core";

/**
 * The single cached GitHub contribution snapshot (GHB-001). The check keeps it to one row. It never holds the
 * token or any secret: the token lives only in the encrypted `secret` table.
 */
export const githubSnapshot = pgTable(
  "github_snapshot",
  {
    id: smallint("id").primaryKey().default(1),
    username: text("username").notNull(),
    calendar: jsonb("calendar"),
    total: integer("total"),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }),
    lastAttemptAt: timestamp("last_attempt_at", { withTimezone: true }),
    lastErrorCode: text("last_error_code"),
    lastErrorAt: timestamp("last_error_at", { withTimezone: true }),
    rateLimitResetAt: timestamp("rate_limit_reset_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [check("github_snapshot_single_row", sql`${table.id} = 1`)],
);

export type GithubSnapshotRow = typeof githubSnapshot.$inferSelect;
