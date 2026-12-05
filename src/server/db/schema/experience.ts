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

/** A generated WebP variant of an uploaded image (EXP-011). */
export type ExperienceMediaVariant = { key: string; width: number; height: number };

/** One gallery photo, in gallery order (EXP-001). */
export type ExperienceGalleryItemRow = {
  id: string;
  key: string;
  variants: ExperienceMediaVariant[];
  width: number;
  height: number;
  caption: string;
};

export type ExperienceEmploymentType = "full-time" | "part-time" | "contract" | "freelance" | "internship";

/** The editable shape of a role: the published columns and the `draft` snapshot hold the same fields (EXP-001). */
export type ExperienceSnapshotRow = {
  slug: string;
  role: string;
  company: string;
  location: string;
  employmentType: ExperienceEmploymentType;
  /** `YYYY-MM`; null only while an unpublished draft has none. */
  startMonth: string | null;
  endMonth: string | null;
  isCurrent: boolean;
  logoKey: string | null;
  logoVariants: ExperienceMediaVariant[];
  summary: string;
  details: RichTextDoc;
  skills: string[];
  gallery: ExperienceGalleryItemRow[];
  metaTitle: string;
  metaDescription: string;
  ogImageKey: string | null;
  showOnHomepage: boolean;
  showDetailsLink: boolean;
};

/**
 * One role (EXP-001). The published columns power public reads (only `status = 'published'` rows, tag
 * `experience`); the nullable `draft` JSONB holds uncommitted edits. `version` is the optimistic-concurrency
 * counter of this row; the list order lives in `position` (`experience_order.version` guards reorders).
 */
export const experience = pgTable(
  "experience",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    status: text("status").$type<"draft" | "published">().notNull().default("draft"),
    position: integer("position").notNull().default(0),
    role: text("role").notNull().default(""),
    company: text("company").notNull().default(""),
    location: text("location").notNull().default(""),
    employmentType: text("employment_type")
      .$type<ExperienceEmploymentType>()
      .notNull()
      .default("full-time"),
    startMonth: text("start_month"),
    endMonth: text("end_month"),
    isCurrent: boolean("is_current").notNull().default(false),
    logoKey: text("logo_key"),
    logoVariants: jsonb("logo_variants").$type<ExperienceMediaVariant[]>().notNull().default([]),
    summary: text("summary").notNull().default(""),
    details: jsonb("details").$type<RichTextDoc>().notNull(),
    detailsText: text("details_text").notNull().default(""),
    skills: text("skills").array().notNull().default(sql`'{}'::text[]`),
    gallery: jsonb("gallery").$type<ExperienceGalleryItemRow[]>().notNull().default([]),
    metaTitle: text("meta_title").notNull().default(""),
    metaDescription: text("meta_description").notNull().default(""),
    ogImageKey: text("og_image_key"),
    showOnHomepage: boolean("show_on_homepage").notNull().default(true),
    showDetailsLink: boolean("show_details_link").notNull().default(true),
    draft: jsonb("draft").$type<ExperienceSnapshotRow | null>(),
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
    check("experience_status", sql`${table.status} in ('draft', 'published')`),
    index("experience_position_idx").on(table.position),
  ],
);

/** Old published slugs of a role; `/experience/<old>` answers 308 to the current slug (EXP-007, OD-100). */
export const experienceSlugRedirect = pgTable("experience_slug_redirect", {
  oldSlug: text("old_slug").primaryKey(),
  experienceId: uuid("experience_id")
    .notNull()
    .references(() => experience.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Single-row version of the role order (EXP-008): a reorder with a stale version is refused. */
export const experienceOrder = pgTable(
  "experience_order",
  {
    id: smallint("id").primaryKey().default(1),
    version: integer("version").notNull().default(1),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [check("experience_order_single_row", sql`${table.id} = 1`)],
);
