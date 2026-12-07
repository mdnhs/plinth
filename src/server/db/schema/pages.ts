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
import type { RichTextDoc } from "../../../shared/lib/rich-text/types";

/** The fixed page keys (PGS-001): About, the two legal pages and the 404 copy. */
export type SitePageKey = "about" | "privacy" | "terms" | "not_found";

/** The About page's section switches (PGS-001, PGS-080); each is on by default. */
export type AboutPageOptions = {
  showExperience: boolean;
  showEducation: boolean;
  showStack: boolean;
};

/**
 * One owner-edited page (PGS-001). The key is fixed (`site_pages_key` check), so there is one row per page at most; a
 * missing row reads as the defaults (PGS-002, OD-208). `body` is the stored rich text (RTE-002) and `body_text` its
 * plain text (RTE-022). `content_updated_at` moves only when the title, intro or body change (OD-213). No draft
 * column: Save publishes (OD-210). `version` is 0 for a row created by the first save before it is bumped to 1.
 */
export const sitePages = pgTable(
  "site_pages",
  {
    key: text("key").$type<SitePageKey>().primaryKey(),
    title: text("title").notNull().default(""),
    intro: text("intro").notNull().default(""),
    body: jsonb("body").$type<RichTextDoc>(),
    bodyText: text("body_text").notNull().default(""),
    /** "Show on site" (PGS-008): a page is public only while it is on and has text. */
    visible: boolean("visible").notNull().default(false),
    /** About only (null for the other keys). */
    options: jsonb("options").$type<AboutPageOptions>(),
    metaTitle: text("meta_title"),
    metaDescription: text("meta_description"),
    /** "In Google" (PGS-101). */
    indexed: boolean("indexed").notNull().default(true),
    contentUpdatedAt: timestamp("content_updated_at", { withTimezone: true }),
    version: integer("version").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    check("site_pages_key", sql`${table.key} in ('about', 'privacy', 'terms', 'not_found')`),
  ],
);

/**
 * The single footer row (PGS-001, PGS-005): the owner's overrides; every null field falls back (the wordmark and the
 * copyright holder to the full name or the site title, the license label to "License", no license link without a
 * URL). A database without the row reads the fallbacks with version 0.
 */
export const siteFooter = pgTable(
  "site_footer",
  {
    id: smallint("id").primaryKey().default(1),
    wordmark: text("wordmark"),
    copyrightHolder: text("copyright_holder"),
    licenseLabel: text("license_label"),
    licenseUrl: text("license_url"),
    version: integer("version").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [check("site_footer_single_row", sql`${table.id} = 1`)],
);
