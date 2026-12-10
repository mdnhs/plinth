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
import type { MediaVariant } from "./gallery";

/**
 * One testimonial (TST-001): a quote with its author. There is no draft column, no slug, no rating and no link
 * (OD-225, OD-226): Save writes the row and `visible` ("Show on site") is the public state. Empty `authorRole`,
 * `company` and `initials` mean "not set" (the initials are then derived from the name, TST-009). `version` is the
 * optimistic-concurrency counter of this row; the list order lives in `position` (`testimonials_order.version`
 * guards reorders).
 */
export const testimonials = pgTable(
  "testimonials",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    quote: text("quote").notNull(),
    authorName: text("author_name").notNull(),
    authorRole: text("author_role").notNull().default(""),
    company: text("company").notNull().default(""),
    initials: text("initials").notNull().default(""),
    avatarKey: text("avatar_key"),
    avatarVariants: jsonb("avatar_variants").$type<MediaVariant[]>().notNull().default([]),
    visible: boolean("visible").notNull().default(true),
    position: integer("position").notNull().default(0),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [index("testimonials_visible_position_idx").on(table.visible, table.position)],
);

/** Single-row version of the testimonials order (TST-007): a reorder with a stale version is refused. */
export const testimonialsOrder = pgTable(
  "testimonials_order",
  {
    id: smallint("id").primaryKey().default(1),
    version: integer("version").notNull().default(1),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [check("testimonials_order_single_row", sql`${table.id} = 1`)],
);
