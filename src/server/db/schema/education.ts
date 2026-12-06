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

export type EducationType = "degree" | "course" | "certificate";

/**
 * One education entry (EDU-001): a degree, course or certificate. There is no draft column and no slug (OD-158):
 * Save writes the row and `visible` ("Show on site") is the public state. `version` is the optimistic-concurrency
 * counter of this row; the list order lives in `position` (`education_order.version` guards reorders).
 */
export const education = pgTable(
  "education",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    type: text("type").$type<EducationType>().notNull().default("degree"),
    /** The title: degree, course or certificate name. */
    degree: text("degree").notNull(),
    institution: text("institution").notNull(),
    location: text("location").notNull().default(""),
    startYear: integer("start_year").notNull(),
    /** Null while ongoing ("Present"). */
    endYear: integer("end_year"),
    result: text("result").notNull().default(""),
    logoKey: text("logo_key"),
    logoVariants: jsonb("logo_variants").$type<MediaVariant[]>().notNull().default([]),
    visible: boolean("visible").notNull().default(true),
    position: integer("position").notNull().default(0),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    check("education_type", sql`${table.type} in ('degree', 'course', 'certificate')`),
    index("education_visible_position_idx").on(table.visible, table.position),
  ],
);

/** Single-row version of the education order (EDU-007): a reorder with a stale version is refused. */
export const educationOrder = pgTable(
  "education_order",
  {
    id: smallint("id").primaryKey().default(1),
    version: integer("version").notNull().default(1),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [check("education_order_single_row", sql`${table.id} = 1`)],
);
