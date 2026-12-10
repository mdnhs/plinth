import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import type { RichTextDoc } from "@/shared/lib/rich-text/types";
import type { GalleryItemRow, MediaVariant } from "./gallery";

/** The editable shape of a project: the published columns and the `draft` snapshot hold the same fields (PRJ-001). */
export type ProjectSnapshotRow = {
  slug: string;
  name: string;
  role: string;
  category: string;
  /** Null only while an unpublished draft has none. */
  year: number | null;
  liveUrl: string | null;
  repoUrl: string | null;
  featured: boolean;
  coverKey: string | null;
  coverVariants: MediaVariant[];
  coverPattern: string | null;
  summary: string;
  impact: string;
  details: RichTextDoc;
  stack: string[];
  gallery: GalleryItemRow[];
  metaTitle: string;
  metaDescription: string;
  ogImageKey: string | null;
  showOnHomepage: boolean;
  showCaseStudy: boolean;
};

/**
 * One project (PRJ-001). The published columns power public reads (only `status = 'published'` rows, tag
 * `projects`); the nullable `draft` JSONB holds uncommitted edits. `version` is the optimistic-concurrency counter of
 * this row; the list order lives in `position` (`project_order.version` guards reorders).
 */
export const project = pgTable(
  "project",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    status: text("status").$type<"draft" | "published">().notNull().default("draft"),
    position: integer("position").notNull().default(0),
    name: text("name").notNull().default(""),
    role: text("role").notNull().default(""),
    category: text("category").notNull().default(""),
    year: integer("year"),
    liveUrl: text("live_url"),
    repoUrl: text("repo_url"),
    featured: boolean("featured").notNull().default(false),
    coverKey: text("cover_key"),
    coverVariants: jsonb("cover_variants").$type<MediaVariant[]>().notNull().default([]),
    coverPattern: text("cover_pattern"),
    summary: text("summary").notNull().default(""),
    impact: text("impact").notNull().default(""),
    details: jsonb("details").$type<RichTextDoc>().notNull(),
    detailsText: text("details_text").notNull().default(""),
    stack: text("stack")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    gallery: jsonb("gallery").$type<GalleryItemRow[]>().notNull().default([]),
    metaTitle: text("meta_title").notNull().default(""),
    metaDescription: text("meta_description").notNull().default(""),
    ogImageKey: text("og_image_key"),
    showOnHomepage: boolean("show_on_homepage").notNull().default(true),
    showCaseStudy: boolean("show_case_study").notNull().default(true),
    draft: jsonb("draft").$type<ProjectSnapshotRow | null>(),
    version: integer("version").notNull().default(1),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    draftUpdatedAt: timestamp("draft_updated_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    check("project_status", sql`${table.status} in ('draft', 'published')`),
    index("project_status_position_idx").on(table.status, table.position),
  ],
);

/** Old published slugs of a project; `/projects/<old>` answers 308 to the current slug (PRJ-008). */
export const projectSlugRedirect = pgTable("project_slug_redirect", {
  oldSlug: text("old_slug").primaryKey(),
  projectId: uuid("project_id")
    .notNull()
    .references(() => project.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Single-row version of the project order (PRJ-009): a reorder with a stale version is refused. */
export const projectOrder = pgTable(
  "project_order",
  {
    id: smallint("id").primaryKey().default(1),
    version: integer("version").notNull().default(1),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [check("project_order_single_row", sql`${table.id} = 1`)],
);
