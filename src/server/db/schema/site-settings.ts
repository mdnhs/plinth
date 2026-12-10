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

export type SeoCheckIssueRow = {
  id: string;
  severity: "error" | "warning";
  title: string;
  detail: string;
  fixHref: string;
  fixLabel: string;
};

export type SeoCheckStoredResult = {
  score: number;
  passedCount: number;
  totalChecks: number;
  issues: SeoCheckIssueRow[];
};

/** Single-row table (SET-001): the `id = 1` check makes a second row impossible. */
export const siteSettings = pgTable(
  "site_settings",
  {
    id: smallint("id").primaryKey().default(1),
    mode: text("mode").notNull().default("system"),
    accent: text("accent").notNull().default("green"),
    /** Owner-picked brand colour, `#rrggbb` lowercase; when set it replaces the preset accent. */
    accentCustom: text("accent_custom"),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    contactEmail: text("contact_email"),
    version: integer("version").notNull().default(1),
    storageAccountId: text("storage_account_id"),
    storageBucket: text("storage_bucket"),
    storageAccessKeyId: text("storage_access_key_id"),
    storagePublicBaseUrl: text("storage_public_base_url"),
    storageCheckOk: boolean("storage_check_ok"),
    storageCheckReason: text("storage_check_reason"),
    metaTitle: text("meta_title"),
    ogImageKey: text("og_image_key"),
    titleTemplate: text("title_template"),
    seoIndexingEnabled: boolean("seo_indexing_enabled").notNull().default(true),
    seoSitemapEnabled: boolean("seo_sitemap_enabled").notNull().default(true),
    seoStructuredDataEnabled: boolean("seo_structured_data_enabled").notNull().default(true),
    seoCanonicalEnabled: boolean("seo_canonical_enabled").notNull().default(true),
    seoCheckAt: timestamp("seo_check_at", { withTimezone: true }),
    seoCheckResult: jsonb("seo_check_result").$type<SeoCheckStoredResult | null>(),
    githubUsername: text("github_username"),
    /**
     * The site time zone (OD-189): an IANA name (`Europe/Berlin`), set from the owner's browser zone on the first
     * blog post save; null means UTC. Blog dates and schedule times are shown in it.
     */
    timeZone: text("time_zone"),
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
    check(
      "site_settings_accent_custom_valid",
      sql`${table.accentCustom} is null or ${table.accentCustom} ~ '^#[0-9a-f]{6}$'`,
    ),
  ],
);
