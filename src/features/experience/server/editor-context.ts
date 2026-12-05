import type { Db } from "@/server/db/client";
import { readAdminExperienceList } from "./queries";
import { getPublishedExperience } from "./service";

/**
 * What the editor needs besides the role (EXP-036, EXP-012): skill suggestions from the other published roles
 * (OD-97) and the storage state for a new role.
 */
export async function readExperienceEditorContext(db: Db, excludeId: string | null) {
  const [published, list] = await Promise.all([
    getPublishedExperience(),
    readAdminExperienceList(db),
  ]);
  const skillPool = published.filter((r) => r.id !== excludeId).flatMap((r) => r.skills);
  return {
    skillPool,
    storage: { configured: list.storageConfigured, publicBaseUrl: list.storagePublicBaseUrl },
  };
}
