import type { Db } from "./client";
import { homepageLayout, siteSettings, type HomepageSectionRow } from "./schema";

/**
 * The documented site settings defaults (SET-001, SET-002): the seed inserts them and `getSiteSettings` returns
 * them when the row is missing. Default data lives here; sample data only in `seed-sample.ts` (CLAUDE.md).
 */
export const SITE_SETTINGS_DEFAULTS = {
  mode: "light",
  accent: "green",
  title: "Plinth",
  description: "",
} as const;

/**
 * Default homepage section order and visibility (`SEC-003`): the rows of the 1920 home, Figma `2062:5743` (OD-277).
 * Hero is locked first and not stored here. A stored layout missing a type gets it appended in this order (SEC-004).
 */
export const HOMEPAGE_LAYOUT_DEFAULTS: readonly HomepageSectionRow[] = [
  { type: "experience", visible: true },
  { type: "projects", visible: true },
  // TST-026, OD-229: Testimonials right after Projects, as on the 1920 home.
  { type: "testimonials", visible: true },
  { type: "github", visible: true },
  { type: "stack", visible: true },
  { type: "education", visible: true },
  { type: "blog", visible: true },
  // Let's Talk, last as on the 1920 home (MSG-041).
  { type: "contact", visible: true },
];

/**
 * The default seed (`pnpm db:seed`, safe for production): neutral settings and layout rows only. It never creates
 * a profile, so no identity is published until the owner publishes one. Sample content for tests and local
 * development lives in `seed-sample.ts`, behind the explicit `--sample` flag. Idempotent.
 */
export async function seed(db: Db): Promise<void> {
  await db
    .insert(siteSettings)
    .values({ id: 1, ...SITE_SETTINGS_DEFAULTS })
    .onConflictDoNothing();
  await db
    .insert(homepageLayout)
    .values({ id: 1, sections: HOMEPAGE_LAYOUT_DEFAULTS.map((s) => ({ ...s })) })
    .onConflictDoNothing();
}
