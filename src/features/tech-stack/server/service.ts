import { cacheLife, cacheTag } from "next/cache";
import type { z } from "zod";
import { cacheTags, commitAndRevalidate } from "@/server/cache";
import { getDb, type Db } from "@/server/db/client";
import { VersionConflictError } from "@/server/errors";
import {
  displaySettingsSchema,
  groupInputSchema,
  technologyInputSchema,
  type AdminGroup,
  type AdminTechStack,
  type AdminTechnology,
  type DisplaySettings,
  type PublicTechStack,
} from "../schemas/tech-stack";
import {
  isUniqueViolation,
  nameTaken,
  notFound,
  orderMismatch,
  versionConflict,
  type NameTaken,
  type NotFound,
  type OrderMismatch,
  type TechStackFailure,
  type ValidationFailed,
  type VersionConflict,
} from "./errors";
import { readTechnologyKeys } from "./key-references";
import { cleanupTechStackMedia, type TechStackMediaDeps } from "./media";
import {
  GroupNameTakenError,
  OrderMismatchError,
  TechStackMissingError,
  insertGroup,
  insertTechnology,
  readAdminGroup as readAdminGroupRow,
  readAdminTechStack as readAdminTechStackRows,
  readAdminTechnology as readAdminTechnologyRow,
  readTechnologyWriteState,
  readVisibleTechStack,
  removeGroup,
  removeTechnology,
  writeDisplaySettings,
  writeGroupName,
  writeGroupOrder,
  writeTechnology,
  writeTechnologyOrder,
} from "./queries";

export type TechStackServiceDeps = { db?: Db };

/** Storage for removing objects a write leaves unreferenced (TEC-015). */
export type TechStackWriteDeps = TechStackServiceDeps & TechStackMediaDeps;

const db = (deps: TechStackServiceDeps) => deps.db ?? getDb();

/** The one tag public tech stack reads carry (TEC-002); writes that can change the site revalidate it. */
const PUBLIC_TAGS = [cacheTags.techStack];

/** Revalidates `tech-stack` after `work` committed (read-your-writes before the answer). */
const commitPublic = <T>(work: () => Promise<T>) => commitAndRevalidate(PUBLIC_TAGS, work);

/** Validates with `schema`, or answers `validation_failed` with field paths (TEC-006). */
function parse<S extends z.ZodType>(
  schema: S,
  value: unknown,
): { ok: true; input: z.output<S> } | ValidationFailed {
  const result = schema.safeParse(value);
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
function failureOf(error: unknown): NotFound | VersionConflict | OrderMismatch | NameTaken {
  if (error instanceof TechStackMissingError) return notFound;
  if (error instanceof VersionConflictError) return versionConflict;
  if (error instanceof OrderMismatchError) return orderMismatch;
  if (error instanceof GroupNameTakenError || isUniqueViolation(error)) return nameTaken;
  throw error;
}

/**
 * Removes the objects technologies held before a write and no longer hold (TEC-015). Runs after the commit and the
 * revalidation; never fails the write.
 */
async function cleanup(
  before: Set<string>,
  after: () => Promise<Set<string>>,
  deps: TechStackWriteDeps,
  label: string,
): Promise<void> {
  if (before.size === 0) return;
  try {
    await cleanupTechStackMedia(before, await after(), { ...deps, db: db(deps) }, label);
  } catch (error) {
    console.error(`tech stack ${label}: media cleanup skipped`, error);
  }
}

/**
 * The visible stack and the display settings (TEC-002, TEC-008), cached and tagged `tech-stack` (and
 * `site-settings`, whose public media URL the logo URLs use). No groups and the display defaults when there are
 * none or the tables are missing.
 */
export async function getVisibleTechStack(): Promise<PublicTechStack> {
  "use cache";
  cacheTag(cacheTags.techStack, cacheTags.siteSettings);
  cacheLife("max");
  return readVisibleTechStack(getDb());
}

/** Uncached admin state (TEC-030): every group and technology in order, settings, versions and storage state. */
export async function readAdminTechStack(deps: TechStackServiceDeps = {}): Promise<AdminTechStack> {
  return readAdminTechStackRows(db(deps));
}

/** Uncached admin state of one technology, or null when the id is unknown. */
export async function readAdminTechnology(
  id: string,
  deps: TechStackServiceDeps = {},
): Promise<AdminTechnology | null> {
  return readAdminTechnologyRow(db(deps), id);
}

/**
 * Appends a group (TEC-007) with version 1 and bumps the group order version. An empty group changes nothing
 * public, so nothing is revalidated. A name another group holds (case-insensitively) answers `name_taken`.
 */
export async function createGroup(
  value: unknown,
  deps: TechStackServiceDeps = {},
): Promise<{ ok: true; group: AdminGroup; groupsVersion: number } | ValidationFailed | NameTaken> {
  const parsed = parse(groupInputSchema, value);
  if (!parsed.ok) return parsed;
  const database = db(deps);
  let created: { id: string; groupsVersion: number };
  try {
    created = await insertGroup(database, parsed.input.name);
  } catch (error) {
    if (error instanceof GroupNameTakenError || isUniqueViolation(error)) return nameTaken;
    throw error;
  }
  const group = await readAdminGroupRow(database, created.id);
  if (!group) throw new Error("created tech stack group not found");
  return { ok: true, group, groupsVersion: created.groupsVersion };
}

/**
 * Renames a group (TEC-007) from the group input `{ name }`: version checked (`version_conflict` otherwise, nothing
 * written), `name_taken` for a name another group holds. Revalidates `tech-stack` when the group shows a visible
 * technology.
 */
export async function renameGroup(
  id: string,
  value: unknown,
  version: number,
  deps: TechStackServiceDeps = {},
): Promise<{ ok: true; group: AdminGroup } | TechStackFailure> {
  const parsed = parse(groupInputSchema, value);
  if (!parsed.ok) return parsed;
  const database = db(deps);
  try {
    const { hasVisible } = await writeGroupName(database, id, parsed.input.name, version);
    if (hasVisible) await commitPublic(async () => undefined);
  } catch (error) {
    return failureOf(error);
  }
  const group = await readAdminGroupRow(database, id);
  if (!group) return notFound;
  return { ok: true, group };
}

/**
 * Deletes a group and its technologies in one transaction (TEC-007): version checked, group positions compacted,
 * the group order version bumped; revalidates `tech-stack` when any deleted technology was visible, then cleans up
 * every deleted logo except keys any feature still references (TEC-015). Answers the new group order version.
 */
export async function deleteGroup(
  id: string,
  version: number,
  deps: TechStackWriteDeps = {},
): Promise<{ ok: true; groupsVersion: number } | NotFound | VersionConflict> {
  let removed: { visible: boolean; keys: Set<string>; groupsVersion: number };
  try {
    removed = await removeGroup(db(deps), id, version);
  } catch (error) {
    if (error instanceof TechStackMissingError) return notFound;
    if (error instanceof VersionConflictError) return versionConflict;
    throw error;
  }
  if (removed.visible) await commitPublic(async () => undefined);
  await cleanup(removed.keys, async () => new Set(), deps, "group delete");
  return { ok: true, groupsVersion: removed.groupsVersion };
}

/**
 * Reorders every group (TEC-009): `ids` must be each group exactly once (`order_mismatch` otherwise) and `version`
 * the current group order version (`version_conflict` otherwise); nothing changes on a failure. Revalidates
 * `tech-stack`.
 */
export async function reorderGroups(
  ids: string[],
  version: number,
  deps: TechStackServiceDeps = {},
): Promise<{ ok: true; groupsVersion: number } | VersionConflict | OrderMismatch> {
  try {
    const groupsVersion = await commitPublic(() => writeGroupOrder(db(deps), ids, version));
    return { ok: true, groupsVersion };
  } catch (error) {
    if (error instanceof VersionConflictError) return versionConflict;
    if (error instanceof OrderMismatchError) return orderMismatch;
    throw error;
  }
}

/**
 * Creates a technology at the end of its group (TEC-003) with version 1 and bumps the group's version
 * (`not_found` for an unknown group). A visible technology revalidates `tech-stack` before the answer.
 */
export async function createTechnology(
  value: unknown,
  deps: TechStackServiceDeps = {},
): Promise<
  { ok: true; technology: AdminTechnology; groupVersion: number } | ValidationFailed | NotFound
> {
  const parsed = parse(technologyInputSchema, value);
  if (!parsed.ok) return parsed;
  const database = db(deps);
  const insert = () => insertTechnology(database, parsed.input);
  let created: { id: string; groupVersion: number };
  try {
    created = parsed.input.visible ? await commitPublic(insert) : await insert();
  } catch (error) {
    if (error instanceof TechStackMissingError) return notFound;
    throw error;
  }
  const technology = await readAdminTechnologyRow(database, created.id);
  if (!technology) throw new Error("created technology not found");
  return { ok: true, technology, groupVersion: created.groupVersion };
}

/**
 * Saves a technology (TEC-004): Save publishes (OD-179). The version must be current (`version_conflict`
 * otherwise, nothing written). A changed group moves it to the end of the target group; `groupVersions` holds both
 * groups' new versions (empty without a move). Revalidates `tech-stack` before the answer when the technology is or
 * was visible; a hidden one that stays hidden revalidates nothing. A replaced or removed logo is then cleaned up.
 */
export async function saveTechnology(
  id: string,
  value: unknown,
  version: number,
  deps: TechStackWriteDeps = {},
): Promise<
  | { ok: true; technology: AdminTechnology; groupVersions: Record<string, number> }
  | ValidationFailed
  | NotFound
  | VersionConflict
> {
  const parsed = parse(technologyInputSchema, value);
  if (!parsed.ok) return parsed;
  const database = db(deps);
  const before = await readTechnologyWriteState(database, id);
  if (!before) return notFound;
  if (before.version !== version) return versionConflict;
  // The write is version checked, so the state read above is the state it replaces.
  const write = () => writeTechnology(database, id, parsed.input, version);
  let groupVersions: Record<string, number>;
  try {
    ({ groupVersions } =
      before.visible || parsed.input.visible ? await commitPublic(write) : await write());
  } catch (error) {
    if (error instanceof TechStackMissingError) return notFound;
    if (error instanceof VersionConflictError) return versionConflict;
    throw error;
  }
  await cleanup(before.keys, () => readTechnologyKeys(database, id), deps, "save");
  const technology = await readAdminTechnologyRow(database, id);
  if (!technology) return notFound;
  return { ok: true, technology, groupVersions };
}

/**
 * Deletes a technology (TEC-005): version checked, its group's positions compacted and version bumped; a visible
 * technology revalidates `tech-stack`. Its logo is then cleaned up except keys any feature still references
 * (TEC-015). Answers the group's new version, so the next reorder of that group does not answer 409.
 */
export async function deleteTechnology(
  id: string,
  version: number,
  deps: TechStackWriteDeps = {},
): Promise<{ ok: true; groupId: string; groupVersion: number } | NotFound | VersionConflict> {
  let removed: Awaited<ReturnType<typeof removeTechnology>>;
  try {
    removed = await removeTechnology(db(deps), id, version);
  } catch (error) {
    if (error instanceof TechStackMissingError) return notFound;
    if (error instanceof VersionConflictError) return versionConflict;
    throw error;
  }
  if (removed.visible) await commitPublic(async () => undefined);
  await cleanup(removed.keys, async () => new Set(), deps, "delete");
  return { ok: true, groupId: removed.groupId, groupVersion: removed.groupVersion };
}

/**
 * Reorders one group's technologies (TEC-009): `ids` must be each of its technologies exactly once
 * (`order_mismatch` otherwise) and `version` the group's current version (`version_conflict` otherwise, `not_found`
 * for an unknown group); nothing changes on a failure. Revalidates `tech-stack`.
 */
export async function reorderTechnologies(
  groupId: string,
  ids: string[],
  version: number,
  deps: TechStackServiceDeps = {},
): Promise<{ ok: true; groupVersion: number } | NotFound | VersionConflict | OrderMismatch> {
  try {
    const groupVersion = await commitPublic(() =>
      writeTechnologyOrder(db(deps), groupId, ids, version),
    );
    return { ok: true, groupVersion };
  } catch (error) {
    if (error instanceof TechStackMissingError) return notFound;
    if (error instanceof VersionConflictError) return versionConflict;
    if (error instanceof OrderMismatchError) return orderMismatch;
    throw error;
  }
}

/**
 * Saves the display settings (TEC-010): upserts the single row when `version` is current (0 before the first save;
 * `version_conflict` otherwise, nothing written), bumps it and revalidates `tech-stack`.
 */
export async function saveDisplaySettings(
  value: unknown,
  version: number,
  deps: TechStackServiceDeps = {},
): Promise<
  | { ok: true; settings: DisplaySettings; settingsVersion: number }
  | ValidationFailed
  | VersionConflict
> {
  const parsed = parse(displaySettingsSchema, value);
  if (!parsed.ok) return parsed;
  const database = db(deps);
  try {
    const written = await commitPublic(() => writeDisplaySettings(database, parsed.input, version));
    return { ok: true, settings: written.settings, settingsVersion: written.version };
  } catch (error) {
    if (error instanceof VersionConflictError) return versionConflict;
    throw error;
  }
}
