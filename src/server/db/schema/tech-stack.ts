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
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { MediaVariant } from "./gallery";

export type TechStackScrollSpeed = "slow" | "medium" | "fast";

/**
 * One named group of technologies (TEC-001), e.g. "Frontend". `position` is the group order (guarded by
 * `tech_stack_settings.groups_version`); `version` guards the group's own writes: a rename and the order of its
 * technologies (TEC-007, TEC-009). Names are unique case-insensitively (stored trimmed, OD-180).
 */
export const techStackGroups = pgTable(
  "tech_stack_groups",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    position: integer("position").notNull().default(0),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [uniqueIndex("tech_stack_groups_name_lower_idx").on(sql`lower(${table.name})`)],
);

/**
 * One technology (TEC-001): a name, an optional logo and an optional monogram (empty = derived, TEC-011), shown on
 * the site while `visible` ("Show on site"). No draft column and no slug: Save publishes (OD-179). Deleting the
 * group deletes its technologies (FK cascade, TEC-007).
 */
export const technologies = pgTable(
  "technologies",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    groupId: uuid("group_id")
      .notNull()
      .references(() => techStackGroups.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    monogram: text("monogram").notNull().default(""),
    logoKey: text("logo_key"),
    logoVariants: jsonb("logo_variants").$type<MediaVariant[]>().notNull().default([]),
    visible: boolean("visible").notNull().default(true),
    /** Position within its group. */
    position: integer("position").notNull().default(0),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [index("technologies_group_position_idx").on(table.groupId, table.position)],
);

/**
 * The single settings row (TEC-001, TEC-010): the display options of the public section and the group order
 * version. A database without the row reads the defaults (OD-175) with both versions at 0.
 */
export const techStackSettings = pgTable(
  "tech_stack_settings",
  {
    id: smallint("id").primaryKey().default(1),
    autoScroll: boolean("auto_scroll").notNull().default(false),
    showNames: boolean("show_names").notNull().default(true),
    grayscaleUntilHover: boolean("grayscale_until_hover").notNull().default(false),
    scrollSpeed: text("scroll_speed").$type<TechStackScrollSpeed>().notNull().default("slow"),
    /** The group order version (TEC-009). */
    groupsVersion: integer("groups_version").notNull().default(0),
    /** The display settings version (TEC-010). */
    version: integer("version").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    check("tech_stack_settings_single_row", sql`${table.id} = 1`),
    check(
      "tech_stack_settings_scroll_speed",
      sql`${table.scrollSpeed} in ('slow', 'medium', 'fast')`,
    ),
  ],
);
