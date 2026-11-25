import type { Db } from "./client";
import { siteSettings } from "./schema";

/**
 * The documented site settings defaults (SET-001, SET-002): the seed inserts them and `getSiteSettings` returns
 * them when the row is missing. Sample and default data live here only (CLAUDE.md).
 */
export const SITE_SETTINGS_DEFAULTS = {
  mode: "system",
  accent: "green",
  title: "Plinth",
  description: "",
} as const;

/** Idempotent: safe to run any number of times. */
export async function seed(db: Db): Promise<void> {
  await db
    .insert(siteSettings)
    .values({ id: 1, ...SITE_SETTINGS_DEFAULTS })
    .onConflictDoNothing();
}
