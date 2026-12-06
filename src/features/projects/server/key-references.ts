import { eq } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { project, type ProjectSnapshotRow } from "@/server/db/schema";
import { detailsImageKeys } from "../schemas/project";
import { isUndefinedTable } from "./pg-errors";

type KeyFields = Pick<
  ProjectSnapshotRow,
  "coverKey" | "coverVariants" | "gallery" | "ogImageKey" | "details"
>;

/**
 * Every upload key a snapshot stores (PRJ-013): cover and its variants, gallery photos with their variants, the
 * share image and the details images.
 */
export function projectSnapshotKeys(snapshot: KeyFields): Set<string> {
  const keys = new Set<string>();
  if (snapshot.coverKey) keys.add(snapshot.coverKey);
  for (const variant of snapshot.coverVariants ?? []) keys.add(variant.key);
  for (const item of snapshot.gallery ?? []) {
    keys.add(item.key);
    for (const variant of item.variants ?? []) keys.add(variant.key);
  }
  if (snapshot.ogImageKey) keys.add(snapshot.ogImageKey);
  if (snapshot.details) for (const key of detailsImageKeys(snapshot.details)) keys.add(key);
  return keys;
}

const keyColumns = {
  coverKey: project.coverKey,
  coverVariants: project.coverVariants,
  gallery: project.gallery,
  ogImageKey: project.ogImageKey,
  details: project.details,
  draft: project.draft,
};

function rowKeys(row: KeyFields & { draft: ProjectSnapshotRow | null }): Set<string> {
  const keys = projectSnapshotKeys(row);
  if (row.draft) for (const key of projectSnapshotKeys(row.draft)) keys.add(key);
  return keys;
}

/** Every upload key one project stores now (published columns and draft); empty when it does not exist. */
export async function readProjectKeys(db: Db, id: string): Promise<Set<string>> {
  const [row] = await db.select(keyColumns).from(project).where(eq(project.id, id));
  return row ? rowKeys(row) : new Set();
}

/**
 * True when any project stores `key` (published columns or draft). Registered as the `projects` upload key reference
 * source (PRJ-013), so Experience, profile and settings cleanups never delete a key a project holds. A database
 * without the `project` table (migration not applied yet) holds no project keys.
 */
export async function projectReferencesUploadKey(db: Db, key: string): Promise<boolean> {
  try {
    const rows = await db.select(keyColumns).from(project);
    return rows.some((row) => rowKeys(row).has(key));
  } catch (error) {
    if (isUndefinedTable(error)) return false;
    throw error;
  }
}
