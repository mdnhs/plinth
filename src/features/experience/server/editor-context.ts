import { and, eq, ne } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { experience } from "@/server/db/schema";
import { readAdminExperienceList } from "./queries";

/**
 * What the editor needs besides the role (EXP-036, EXP-012), read uncached: skill suggestions from the other
 * published roles (OD-97) and the storage state for a new role.
 */
export async function readExperienceEditorContext(db: Db, excludeId: string | null) {
  const published = eq(experience.status, "published");
  const [rows, list] = await Promise.all([
    db
      .select({ skills: experience.skills })
      .from(experience)
      .where(excludeId ? and(published, ne(experience.id, excludeId)) : published)
      .orderBy(experience.position),
    readAdminExperienceList(db),
  ]);
  return {
    skillPool: rows.flatMap((r) => r.skills),
    storage: { configured: list.storageConfigured, publicBaseUrl: list.storagePublicBaseUrl },
  };
}
