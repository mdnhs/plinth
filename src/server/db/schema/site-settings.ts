import { sql } from "drizzle-orm";
import { check, integer, pgTable, smallint, text, timestamp } from "drizzle-orm/pg-core";

/** Single-row table (SET-001): the `id = 1` check makes a second row impossible. */
export const siteSettings = pgTable(
  "site_settings",
  {
    id: smallint("id").primaryKey().default(1),
    mode: text("mode").notNull().default("system"),
    accent: text("accent").notNull().default("green"),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    version: integer("version").notNull().default(1),
    storageAccountId: text("storage_account_id"),
    storageBucket: text("storage_bucket"),
    storageAccessKeyId: text("storage_access_key_id"),
    storagePublicBaseUrl: text("storage_public_base_url"),
    githubUsername: text("github_username"),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    check("site_settings_single_row", sql`${table.id} = 1`),
    check("site_settings_mode_valid", sql`${table.mode} in ('light', 'dark', 'system')`),
    check(
      "site_settings_accent_valid",
      sql`${table.accent} in ('green', 'blue', 'violet', 'orange', 'rose')`,
    ),
  ],
);
