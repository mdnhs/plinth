import { cacheLife, cacheTag, revalidatePath } from "next/cache";
import type { z } from "zod";
import { getStorage, type StorageDriver } from "@/features/storage";
import { cacheTags, commitAndRevalidate } from "@/server/cache";
import { getDb, type Db } from "@/server/db/client";
import {
  experienceCreateSchema,
  experienceEditableSchema,
  experiencePublishableSchema,
  type AdminExperience,
  type AdminExperienceList,
  type ExperienceCreateInput,
  type ExperienceEditable,
  type PublicExperience,
} from "../schemas/experience";
import { ExperienceValidationError } from "./errors";
import {
  clearExperienceDraft,
  insertDuplicate,
  insertExperience,
  isExperienceUploadKeyReferenced,
  readExperienceKeys,
  readAdminExperience as readAdminExperienceRow,
  readAdminExperienceList as readAdminExperienceListRows,
  readPublishedExperience,
  readPublishedExperienceBySlug,
  removeExperience,
  writeExperienceDraft,
  writeOrder,
  writePublishedExperience,
  writeUnpublished,
} from "./queries";

export type ExperienceServiceDeps = { db?: Db };

/** Storage for removing objects a write leaves unreferenced (EXP-005, EXP-091). */
export type ExperienceMediaDeps = ExperienceServiceDeps & {
  storage?: StorageDriver;
  /** Resolves the driver when `storage` is not given (default: the configured R2 driver). */
  getStorage?: () => Promise<StorageDriver>;
  isReferenced?: (key: string) => Promise<boolean>;
};

/**
 * Tags a public-affecting write refreshes: `experience`, and `profile`, because the cached published profile
 * (`cacheLife("max")`) holds the hero's current company from the first published current role (EXP-079).
 */
const PUBLIC_TAGS = [cacheTags.experience, cacheTags.profile];

/**
 * A public-affecting write: the tags above, then the `/experience/[slug]` route as a backstop (EXP-068): Next can cache
 * an entry first rendered for a slug unknown at build without its data tags. The detail page and its share image
 * render per request from the tagged reads (a share image cached per slug did not follow this revalidation).
 */
async function commitPublic<T>(work: () => Promise<T>): Promise<T> {
  const result = await commitAndRevalidate(PUBLIC_TAGS, work);
  try {
    revalidatePath("/experience/[slug]", "page");
  } catch (error) {
    // Outside a request (scripts, unit tests) there is no route cache to revalidate.
    console.warn("experience detail pages not revalidated", error);
  }
  return result;
}

const db = (deps: ExperienceServiceDeps) => deps.db ?? getDb();

/** Parses with `schema` or throws `ExperienceValidationError` with field paths (EXP-004, EXP-006). */
function parse<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  throw new ExperienceValidationError(
    result.error.issues.map((issue) => ({
      path: issue.path.map((p) => (typeof p === "number" ? p : String(p))),
      message: issue.message,
    })),
  );
}

/**
 * Published roles in public order (EXP-002), cached and tagged `experience` (and `site-settings`, whose public
 * media URL the media URLs use). They also expire daily so "Present" durations stay current (OD-108).
 */
export async function getPublishedExperience(): Promise<PublicExperience[]> {
  "use cache";
  cacheTag(cacheTags.experience, cacheTags.siteSettings);
  cacheLife("days");
  return readPublishedExperience(getDb());
}

/** One published role, `{ redirectTo }` for an old slug (EXP-007), or null; cached like the list (EXP-002). */
export async function getPublishedExperienceBySlug(
  slug: string,
): Promise<PublicExperience | { redirectTo: string } | null> {
  "use cache";
  cacheTag(cacheTags.experience, cacheTags.siteSettings);
  cacheLife("days");
  return readPublishedExperienceBySlug(getDb(), slug);
}

export async function readAdminExperienceList(
  deps: ExperienceServiceDeps = {},
): Promise<AdminExperienceList> {
  return readAdminExperienceListRows(db(deps));
}

export async function readAdminExperience(
  id: string,
  deps: ExperienceServiceDeps = {},
): Promise<AdminExperience | null> {
  return readAdminExperienceRow(db(deps), id);
}

/** First save of a new role (EXP-003): a draft row; nothing public changes, so nothing is revalidated. */
export async function createExperienceDraft(
  input: ExperienceCreateInput,
  deps: ExperienceServiceDeps = {},
): Promise<AdminExperience> {
  return insertExperience(db(deps), parse(experienceCreateSchema, input));
}

/**
 * Saves the draft only (EXP-003); never revalidates public reads. Objects the draft no longer stores are removed when
 * nothing else references them (EXP-091), so a key the published copy still uses stays.
 */
export async function saveExperienceDraft(
  id: string,
  input: ExperienceEditable,
  version: number,
  deps: ExperienceMediaDeps = {},
): Promise<AdminExperience> {
  const payload = parse(experienceEditableSchema, input);
  return withMediaCleanup(id, deps, "draft save", () =>
    writeExperienceDraft(db(deps), id, payload, version),
  );
}

/** Publishes after the blocking checks (EXP-004) and revalidates `experience` before returning. */
export async function publishExperience(
  id: string,
  input: ExperienceEditable,
  version: number,
  deps: ExperienceMediaDeps = {},
): Promise<AdminExperience> {
  const payload = parse(experiencePublishableSchema, input);
  // Cleanup runs after the commit and the revalidation, so the public pages no longer use the removed objects.
  return withMediaCleanup(id, deps, "publish", () =>
    commitPublic(() => writePublishedExperience(db(deps), id, payload, version)),
  );
}

/**
 * Discards the draft (EXP-005); the public content is unchanged. Draft-only objects are removed when nothing else
 * references them (EXP-091).
 */
export async function discardExperienceDraft(
  id: string,
  version: number,
  deps: ExperienceMediaDeps = {},
): Promise<AdminExperience> {
  return withMediaCleanup(id, deps, "discard", () => clearExperienceDraft(db(deps), id, version));
}

/** Move to drafts (EXP-005, OD-103): removed from the site, content kept; revalidates `experience`. */
export async function unpublishExperience(
  id: string,
  version: number,
  deps: ExperienceServiceDeps = {},
): Promise<AdminExperience> {
  return commitPublic(() => writeUnpublished(db(deps), id, version));
}

/** Duplicate (EXP-005, OD-102): a draft copy below the original; nothing public changes. */
export async function duplicateExperience(
  id: string,
  deps: ExperienceServiceDeps = {},
): Promise<AdminExperience> {
  return insertDuplicate(db(deps), id);
}

export type DeleteExperienceDeps = ExperienceMediaDeps;

/**
 * Deletes each of `keys` that no role, the profile or settings references any more (asked after the write committed,
 * so a key the saved draft or the published copy holds is never removed). Best effort: unconfigured storage, a
 * failing lookup (counts as referenced) or a failing delete keeps the object and never fails the request.
 */
async function deleteUnreferencedKeys(
  keys: Iterable<string>,
  deps: ExperienceMediaDeps,
  label: string,
): Promise<void> {
  const database = db(deps);
  let storage: StorageDriver;
  try {
    storage = deps.storage ?? (await (deps.getStorage ?? getStorage)());
  } catch (error) {
    console.error(`experience ${label}: storage unavailable, objects kept`, error);
    return;
  }
  const isReferenced =
    deps.isReferenced ?? ((key: string) => isExperienceUploadKeyReferenced(database, key));
  for (const key of keys) {
    const referenced = await isReferenced(key).catch((error: unknown) => {
      console.error(`experience ${label}: reference lookup failed, object kept`, key, error);
      return true;
    });
    if (referenced) continue;
    await storage.delete(key).catch((error: unknown) => {
      console.error(`experience ${label}: could not delete object`, key, error);
    });
  }
}

/**
 * Runs a write on one role, then removes the objects the role stored before and no longer stores (EXP-091): replaced
 * or removed gallery photos, logo, share image and details images, and a discarded draft's media. Runs after the
 * write (and its revalidation) succeeded; cleanup problems are logged and never fail the write.
 */
async function withMediaCleanup<T>(
  id: string,
  deps: ExperienceMediaDeps,
  label: string,
  write: () => Promise<T>,
): Promise<T> {
  const database = db(deps);
  const before = await readExperienceKeys(database, id).catch(() => new Set<string>());
  const result = await write();
  if (before.size === 0) return result;
  try {
    const after = await readExperienceKeys(database, id);
    const dropped = [...before].filter((key) => !after.has(key));
    if (dropped.length > 0) await deleteUnreferencedKeys(dropped, deps, label);
  } catch (error) {
    console.error(`experience ${label}: media cleanup skipped`, error);
  }
  return result;
}

/**
 * Deletes a role (EXP-005) and revalidates `experience`, then removes its stored objects except keys still
 * referenced by another role, the profile or settings. Object cleanup is best effort: unconfigured storage or a
 * failing lookup keeps the objects (an unknown reference state counts as referenced) and never fails the delete.
 */
export async function deleteExperience(
  id: string,
  version: number,
  deps: DeleteExperienceDeps = {},
): Promise<void> {
  const keys = await commitPublic(() => removeExperience(db(deps), id, version));
  if (keys.size === 0) return;
  await deleteUnreferencedKeys(keys, deps, "delete");
}

/** Reorders every role (EXP-008); a stale version or a different id set is a conflict. Revalidates `experience`. */
export async function reorderExperience(
  ids: string[],
  version: number,
  deps: ExperienceServiceDeps = {},
): Promise<{ orderVersion: number }> {
  const orderVersion = await commitPublic(() => writeOrder(db(deps), ids, version));
  return { orderVersion };
}
