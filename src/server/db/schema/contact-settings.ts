import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import type { RichTextDoc } from "@/shared/lib/rich-text/types";

/**
 * The single contact settings row (MSG-001, OD-241): the form switches, the Let's Talk availability line and Book a
 * call link, the owner's topics and quick replies, the retention period and the Contact page. The contact email is
 * not duplicated here (it stays `site_settings.contact_email`) and the social links stay in `profile`. A database
 * without the row reads the defaults with version 0 (MSG-002).
 */
export const contactSettings = pgTable(
  "contact_settings",
  {
    id: smallint("id").primaryKey().default(1),
    formEnabled: boolean("form_enabled").notNull().default(true),
    spamProtection: boolean("spam_protection").notNull().default(true),
    replyTimeLabel: text("reply_time_label").notNull().default(""),
    bookCallLabel: text("book_call_label").notNull().default(""),
    bookCallUrl: text("book_call_url"),
    topics: jsonb("topics").$type<string[]>().notNull().default([]),
    quickReplies: jsonb("quick_replies").$type<string[]>().notNull().default([]),
    /** Days a Done message is kept (MSG-007, OD-247); null keeps it. */
    retentionDays: integer("retention_days").default(365),
    pageVisible: boolean("page_visible").notNull().default(true),
    pageTitle: text("page_title").notNull().default(""),
    pageIntro: text("page_intro").notNull().default(""),
    pageBody: jsonb("page_body").$type<RichTextDoc>(),
    pageBodyText: text("page_body_text").notNull().default(""),
    pageMetaTitle: text("page_meta_title"),
    pageMetaDescription: text("page_meta_description"),
    pageIndexed: boolean("page_indexed").notNull().default(true),
    /** Moves only when the page title, intro or body change (MSG-008). */
    pageContentUpdatedAt: timestamp("page_content_updated_at", { withTimezone: true }),
    version: integer("version").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    check("contact_settings_single_row", sql`${table.id} = 1`),
    check(
      "contact_settings_retention_days",
      sql`${table.retentionDays} is null or ${table.retentionDays} in (30, 90, 180, 365, 730)`,
    ),
  ],
);
