import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { RichTextDoc } from "@/shared/lib/rich-text/types";
import type { MediaVariant } from "./gallery";

export type BlogPostStatus = "draft" | "scheduled" | "published";

/**
 * The editable shape of a post (BLG-001): the published columns and the `draft` snapshot hold the same fields.
 * `publishDate` is the editor's "Publish date" field (an ISO instant, or null for "When I click Publish"); it lives in
 * the draft only (the columns keep `publishedAt`).
 */
export type BlogPostSnapshotRow = {
  slug: string;
  title: string;
  excerpt: string;
  body: RichTextDoc;
  coverKey: string | null;
  coverVariants: MediaVariant[];
  coverAlt: string;
  tags: string[];
  pinned: boolean;
  showOnHomepage: boolean;
  metaTitle: string;
  metaDescription: string;
  ogImageKey: string | null;
  publishDate: string | null;
};

/** The stored draft: the snapshot plus its word count, computed on every save (BLG-011). */
export type BlogPostDraftRow = BlogPostSnapshotRow & { wordCount: number };

/**
 * One blog post (BLG-001). The published columns power public reads (BLG-002, through the visibility rule of
 * BLG-008: `published`, or `scheduled` once `scheduled_at` has passed); the nullable `draft` JSONB holds the
 * editor's unpublished values. `version` is the optimistic-concurrency counter of the row. `updated_at` moves only
 * with the public content (publish, schedule, unschedule, unpublish): draft saves and the due-post promotion keep it,
 * so it is the `dateModified` of the published version (BLG-076, BLG-078). `first_published_at` records the first
 * time the post became public (never-published posts let the slug follow the title, BLG-010).
 */
export const blogPost = pgTable(
  "blog_post",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    status: text("status").$type<BlogPostStatus>().notNull().default("draft"),
    title: text("title").notNull().default(""),
    excerpt: text("excerpt").notNull().default(""),
    body: jsonb("body").$type<RichTextDoc>().notNull(),
    bodyText: text("body_text").notNull().default(""),
    wordCount: integer("word_count").notNull().default(0),
    coverKey: text("cover_key"),
    coverVariants: jsonb("cover_variants").$type<MediaVariant[]>().notNull().default([]),
    coverAlt: text("cover_alt").notNull().default(""),
    tags: text("tags")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    pinned: boolean("pinned").notNull().default(false),
    showOnHomepage: boolean("show_on_homepage").notNull().default(true),
    metaTitle: text("meta_title").notNull().default(""),
    metaDescription: text("meta_description").notNull().default(""),
    ogImageKey: text("og_image_key"),
    draft: jsonb("draft").$type<BlogPostDraftRow | null>(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
    firstPublishedAt: timestamp("first_published_at", { withTimezone: true }),
    version: integer("version").notNull().default(1),
    draftUpdatedAt: timestamp("draft_updated_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    // `$onUpdate` stamps every update; writes that must keep it (draft saves, discards, the due-post promotion) set
    // `updatedAt: sql\`${blogPost.updatedAt}\`` explicitly (see `server/queries.ts`).
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    check("blog_post_status", sql`${table.status} in ('draft', 'scheduled', 'published')`),
    check(
      "blog_post_scheduled_at",
      sql`${table.status} <> 'scheduled' or ${table.scheduledAt} is not null`,
    ),
    // At most one pinned post (OD-193): publishing a pinned post unpins the previous one in the same transaction.
    uniqueIndex("blog_post_single_pin_idx")
      .on(table.pinned)
      .where(sql`${table.pinned}`),
    index("blog_post_status_published_idx").on(table.status, table.publishedAt.desc()),
    index("blog_post_tags_idx").using("gin", table.tags),
  ],
);

/** Old published slugs of a post; `/blog/<old>` answers 308 to the current slug (BLG-010). */
export const blogPostSlugRedirect = pgTable("blog_post_slug_redirect", {
  oldSlug: text("old_slug").primaryKey(),
  postId: uuid("post_id")
    .notNull()
    .references(() => blogPost.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
