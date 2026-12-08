import { sql } from "drizzle-orm";
import { check, integer, jsonb, pgTable, smallint, timestamp } from "drizzle-orm/pg-core";

export type HomepageSectionRow = {
  type:
    | "experience"
    | "github"
    | "projects"
    | "stack"
    | "education"
    | "blog"
    | "testimonials"
    | "contact";
  visible: boolean;
  title?: string;
  intro?: string;
  /** Blog only: the `/blog` lead when it differs from the home intro (OD-206). */
  listIntro?: string;
};

/** Single-row homepage section ordering & visibility (`SEC-001..003`). */
export const homepageLayout = pgTable(
  "homepage_layout",
  {
    id: smallint("id").primaryKey().default(1),
    sections: jsonb("sections").$type<HomepageSectionRow[]>().notNull(),
    version: integer("version").notNull().default(1),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [check("homepage_layout_single_row", sql`${table.id} = 1`)],
);
