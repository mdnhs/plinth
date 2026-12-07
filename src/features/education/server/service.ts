import { cacheLife, cacheTag } from "next/cache";
import { cacheTags, commitAndRevalidate } from "@/server/cache";
import { getDb, type Db } from "@/server/db/client";
import { VersionConflictError } from "@/server/errors";
import { educationJsonLd } from "../lib/json-ld";
import {
  educationInputSchema,
  type AdminEducation,
  type AdminEducationList,
  type EducationInput,
  type PublicEducation,
} from "../schemas/education";
import {
  notFound,
  versionConflict,
  type EducationFailure,
  type ValidationFailed,
  type VersionConflict,
} from "./errors";
import { readEducationKeys } from "./key-references";
import { cleanupEducationMedia, type EducationMediaDeps } from "./media";
import { educationListPayload, type EducationPayload } from "./public-view";
import {
  EducationMissingError,
  insertEducation,
  readAdminEducation as readAdminEducationRow,
  readAdminEducationList as readAdminEducationListRows,
  readVisibleEducation,
  readWriteState,
  removeEducation,
  writeEducation,
  writeEducationOrder,
} from "./queries";

export type EducationServiceDeps = { db?: Db };

/** Storage for removing objects a write leaves unreferenced (EDU-013). */
export type EducationWriteDeps = EducationServiceDeps & EducationMediaDeps;

const db = (deps: EducationServiceDeps) => deps.db ?? getDb();

/** The one tag public education reads carry (EDU-002); writes that can change the site revalidate it. */
const PUBLIC_TAGS = [cacheTags.education];

/** Revalidates `education` after `work` committed (read-your-writes before the answer, EDU-003..EDU-005, EDU-007). */
const commitPublic = <T>(work: () => Promise<T>) => commitAndRevalidate(PUBLIC_TAGS, work);

/** Validates with the input schema, or answers `validation_failed` with field paths (EDU-006). */
function parse(value: unknown): { ok: true; input: EducationInput } | ValidationFailed {
  const result = educationInputSchema.safeParse(value);
  if (result.success) return { ok: true, input: result.data };
  return {
    ok: false,
    code: "validation_failed",
    issues: result.error.issues.map((issue) => ({
      path: issue.path.map((p) => (typeof p === "number" ? p : String(p))),
      message: issue.message,
    })),
  };
}

/** Maps the write errors of the queries to a failure result; anything else is rethrown. */
function failureOf(error: unknown): EducationFailure {
  if (error instanceof EducationMissingError) return notFound;
  if (error instanceof VersionConflictError) return versionConflict;
  throw error;
}

/**
 * Removes the objects an entry held before a write and no longer holds (EDU-013). Runs after the commit and the
 * revalidation; never fails the write.
 */
async function cleanup(
  before: Set<string>,
  after: () => Promise<Set<string>>,
  deps: EducationWriteDeps,
  label: string,
): Promise<void> {
  if (before.size === 0) return;
  try {
    await cleanupEducationMedia(before, await after(), { ...deps, db: db(deps) }, label);
  } catch (error) {
    console.error(`education ${label}: media cleanup skipped`, error);
  }
}

/**
 * The visible entries in `position` order (EDU-002, EDU-008), cached and tagged `education` (and `site-settings`,
 * whose public media URL the logo URLs use). An empty list when there are none or the table is missing.
 */
export async function getVisibleEducation(): Promise<PublicEducation[]> {
  "use cache";
  cacheTag(cacheTags.education, cacheTags.siteSettings);
  cacheLife("max");
  return readVisibleEducation(getDb());
}

/** The home Education section and its JSON-LD (EDU-060, EDU-062, EDU-075). */
export type EducationHomeView = {
  /** The visible entries as the `GET /api/education` payload (EDU-022: the page and the API format alike). */
  items: EducationPayload[];
  /** The `ItemList` JSON-LD of the visible entries, or null when there are none. */
  jsonLd: Record<string, unknown> | null;
};

/**
 * The home section data: the cached visible read (EDU-008) as the public payload. Cached and tagged like
 * `getVisibleEducation` (a write reaches `/` without a redeploy, EDU-064); the program line depends on the current
 * year ("Expected 2027" turns into "Graduated 2027"), so the entry also expires daily, as the Experience timeline.
 */
export async function getEducationHome(): Promise<EducationHomeView> {
  "use cache";
  cacheTag(cacheTags.education, cacheTags.siteSettings);
  cacheLife("days");
  const visible = await getVisibleEducation();
  const now = new Date();
  return { items: educationListPayload(visible, now), jsonLd: educationJsonLd(visible, now) };
}

/** Uncached admin list (EDU-030): every entry in order with the order version and the storage state. */
export async function readAdminEducationList(
  deps: EducationServiceDeps = {},
): Promise<AdminEducationList> {
  return readAdminEducationListRows(db(deps));
}

/** Uncached admin state of one entry, or null when the id is unknown. */
export async function readAdminEducation(
  id: string,
  deps: EducationServiceDeps = {},
): Promise<AdminEducation | null> {
  return readAdminEducationRow(db(deps), id);
}

/**
 * Creates an entry at the top of the order with version 1 and bumps the order version (EDU-003). A visible entry
 * revalidates `education` before the answer; a hidden one changes nothing public.
 */
export async function createEducation(
  value: unknown,
  deps: EducationServiceDeps = {},
): Promise<{ ok: true; entry: AdminEducation; orderVersion: number } | ValidationFailed> {
  const parsed = parse(value);
  if (!parsed.ok) return parsed;
  const database = db(deps);
  const insert = () => insertEducation(database, parsed.input);
  const { id, orderVersion } = parsed.input.visible ? await commitPublic(insert) : await insert();
  const entry = await readAdminEducationRow(database, id);
  if (!entry) throw new Error("created education entry not found");
  return { ok: true, entry, orderVersion };
}

/**
 * Saves an entry (EDU-004): Save publishes (OD-158). The version must be current (`version_conflict` otherwise,
 * nothing written). Revalidates `education` before the answer when the entry is or was visible; a hidden entry that
 * stays hidden revalidates nothing. A replaced or removed logo is then cleaned up (EDU-013).
 */
export async function saveEducation(
  id: string,
  value: unknown,
  version: number,
  deps: EducationWriteDeps = {},
): Promise<{ ok: true; entry: AdminEducation } | EducationFailure> {
  const parsed = parse(value);
  if (!parsed.ok) return parsed;
  const database = db(deps);
  const before = await readWriteState(database, id);
  if (!before) return notFound;
  if (before.version !== version) return versionConflict;
  // The write is version checked, so the state read above is the state it replaces.
  const write = () => writeEducation(database, id, parsed.input, version);
  try {
    if (before.visible || parsed.input.visible) await commitPublic(write);
    else await write();
  } catch (error) {
    return failureOf(error);
  }
  await cleanup(before.keys, () => readEducationKeys(database, id), deps, "save");
  const entry = await readAdminEducationRow(database, id);
  if (!entry) return notFound;
  return { ok: true, entry };
}

/**
 * Deletes an entry (EDU-005): version checked, positions compacted, the order version bumped; a visible entry
 * revalidates `education`. Its logo is then cleaned up except keys any feature still references (EDU-013). Answers
 * the new order version, so the list's next reorder sends it (no 409 after a delete).
 */
export async function deleteEducation(
  id: string,
  version: number,
  deps: EducationWriteDeps = {},
): Promise<{ ok: true; orderVersion: number } | EducationFailure> {
  let removed: { visible: boolean; keys: Set<string>; orderVersion: number };
  try {
    removed = await removeEducation(db(deps), id, version);
  } catch (error) {
    return failureOf(error);
  }
  if (removed.visible) await commitPublic(async () => undefined);
  await cleanup(removed.keys, async () => new Set(), deps, "delete");
  return { ok: true, orderVersion: removed.orderVersion };
}

/**
 * Reorders every entry (EDU-007): `ids` must be each entry exactly once and `version` the current order version;
 * otherwise `version_conflict` and nothing changes. Revalidates `education`.
 */
export async function reorderEducation(
  ids: string[],
  version: number,
  deps: EducationServiceDeps = {},
): Promise<{ ok: true; orderVersion: number } | VersionConflict> {
  try {
    const orderVersion = await commitPublic(() => writeEducationOrder(db(deps), ids, version));
    return { ok: true, orderVersion };
  } catch (error) {
    if (error instanceof VersionConflictError) return versionConflict;
    throw error;
  }
}
