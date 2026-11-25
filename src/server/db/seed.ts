import type { Db } from "./client";
import { siteSettings } from "./schema";

/** Sample and default data live here only (CLAUDE.md). Idempotent: safe to run any number of times. */
export async function seed(db: Db): Promise<void> {
  await db
    .insert(siteSettings)
    .values({ id: 1, title: "Plinth", description: "" })
    .onConflictDoNothing();
}
