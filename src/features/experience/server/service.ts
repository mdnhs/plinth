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

/**
 * Tags a public-affecting write refreshes: `experience`, and `profile`, because the cached published profile
 * (`cacheLife("max")`) holds the hero's current company from the first published current role (EXP-079).
 */
const PUBLIC_TAGS = [cacheTags.experience, cacheTags.profile];

/**
 * A public-affecting write: the tags above, then the `/experience/[slug]` route. Next caches an entry first rendered
 * for a slug unknown at build (the detail share images) without its data tags, so the route path is revalidated as
 * well (EXP-068); the detail page itself renders per request from the tagged read.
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

/** Saves the draft only (EXP-003); never revalidates public reads. */
export async function saveExperienceDraft(
  id: string,
  input: ExperienceEditable,
  version: number,
  deps: ExperienceServiceDeps = {},
): Promise<AdminExperience> {
  return writeExperienceDraft(db(deps), id, parse(experienceEditableSchema, input), version);
}

/** Publishes after the blocking checks (EXP-004) and revalidates `experience` before returning. */
export async function publishExperience(
  id: string,
  input: ExperienceEditable,
  version: number,
  deps: ExperienceServiceDeps = {},
): Promise<AdminExperience> {
  const payload = parse(experiencePublishableSchema, input);
  return commitPublic(() =>
    writePublishedExperience(db(deps), id, payload, version),
  );
}

/** Discards the draft (EXP-005); the public content is unchanged. */
export async function discardExperienceDraft(
  id: string,
  version: number,
  deps: ExperienceServiceDeps = {},
): Promise<AdminExperience> {
  return clearExperienceDraft(db(deps), id, version);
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

export type DeleteExperienceDeps = ExperienceServiceDeps & {
  storage?: StorageDriver;
  /** Resolves the driver when `storage` is not given (default: the configured R2 driver). */
  getStorage?: () => Promise<StorageDriver>;
  isReferenced?: (key: string) => Promise<boolean>;
};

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
  const database = db(deps);
  const keys = await commitPublic(() =>
    removeExperience(database, id, version),
  );
  if (keys.size === 0) return;
  let storage: StorageDriver;
  try {
    storage = deps.storage ?? (await (deps.getStorage ?? getStorage)());
  } catch (error) {
    console.error("experience delete: storage unavailable, objects kept", error);
    return;
  }
  const isReferenced =
    deps.isReferenced ?? ((key: string) => isExperienceUploadKeyReferenced(database, key));
  for (const key of keys) {
    const referenced = await isReferenced(key).catch((error: unknown) => {
      console.error("experience delete: reference lookup failed, object kept", key, error);
      return true;
    });
    if (referenced) continue;
    await storage.delete(key).catch((error: unknown) => {
      console.error("experience delete: could not delete object", key, error);
    });
  }
}

/** Reorders every role (EXP-008); a stale version or a different id set is a conflict. Revalidates `experience`. */
export async function reorderExperience(
  ids: string[],
  version: number,
  deps: ExperienceServiceDeps = {},
): Promise<{ orderVersion: number }> {
  const orderVersion = await commitPublic(() =>
    writeOrder(db(deps), ids, version),
  );
  return { orderVersion };
}
