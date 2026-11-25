import { index, integer, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

export const rateLimit = pgTable(
  "rate_limit",
  {
    name: text("name").notNull(),
    key: text("key").notNull(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    count: integer("count").notNull().default(0),
    /** End of the row's own window; cleanup deletes by this, whatever the limiter name or window length. */
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.name, table.key] }),
    // The bounded cleanup deletes by expires_at across every limiter (PLT-008).
    index("rate_limit_expires_at_idx").on(table.expiresAt),
  ],
);
