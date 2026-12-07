import { and, asc, eq, gt, sql } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import {
  siteSettings,
  techStackGroups,
  techStackSettings,
  technologies,
  type MediaVariant,
} from "@/server/db/schema";
import { VersionConflictError } from "@/server/errors";
import { mediaUrl } from "@/shared/lib/rich-text/media";
import { monogramFor } from "../lib/format";
import { visibleTechStack } from "../lib/visibility";
import {
  DISPLAY_DEFAULTS,
  technologyLogoVariants,
  type AdminGroup,
  type AdminTechStack,
  type AdminTechnology,
  type DisplaySettings,
  type PublicTechStack,
  type TechnologyInput,
  type TechnologyLogo,
} from "../schemas/tech-stack";
import { isUndefinedTable } from "./errors";
import { technologyKeys } from "./key-references";

type GroupRow = typeof techStackGroups.$inferSelect;
type TechRow = typeof technologies.$inferSelect;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Executor = Db | Tx;

/** The technology or group id is unknown (the service answers `not_found`). */
export class TechStackMissingError extends Error {
  constructor() {
    super("Tech stack item not found");
    this.name = "TechStackMissingError";
  }
}

/** Another group already has this name, case-insensitively (TEC-006, OD-180; the service answers `name_taken`). */
export class GroupNameTakenError extends Error {
  constructor() {
    super("A group with this name already exists");
    this.name = "GroupNameTakenError";
  }
}

/** A reorder whose ids are not the current set exactly once (TEC-009; the service answers `order_mismatch`). */
export class OrderMismatchError extends Error {
  constructor() {
    super("The items changed; reload and try again");
    this.name = "OrderMismatchError";
  }
}

const groupOrder = [asc(techStackGroups.position), asc(techStackGroups.createdAt)] as const;
const techOrder = [asc(technologies.position), asc(technologies.createdAt)] as const;

async function readStorageMeta(
  db: Executor,
): Promise<{ publicBaseUrl: string | null; configured: boolean }> {
  const [settings] = await db
    .select({
      accountId: siteSettings.storageAccountId,
      bucket: siteSettings.storageBucket,
      accessKeyId: siteSettings.storageAccessKeyId,
      publicBaseUrl: siteSettings.storagePublicBaseUrl,
    })
    .from(siteSettings)
    .where(eq(siteSettings.id, 1));
  return {
    publicBaseUrl: settings?.publicBaseUrl ?? null,
    configured: Boolean(
      settings?.accountId && settings.bucket && settings.accessKeyId && settings.publicBaseUrl,
    ),
  };
}

/** The `-w128` and `-w256` URLs of a stored logo (TEC-021), or null without a logo or a safe media base. */
function logoUrls(base: string | null, variants: MediaVariant[]): TechnologyLogo | null {
  const bySize = (width: number) => variants.find((v) => v.width === width);
  const small = bySize(128);
  const large = bySize(256);
  if (!small || !large) return null;
  const url = mediaUrl(base, small.key);
  const url2x = mediaUrl(base, large.key);
  return url && url2x ? { url, url2x } : null;
}

function toAdminTechnology(row: TechRow, base: string | null): AdminTechnology {
  return {
    id: row.id,
    groupId: row.groupId,
    name: row.name,
    monogram: row.monogram,
    logoKey: row.logoKey,
    visible: row.visible,
    position: row.position,
    version: row.version,
    logo: logoUrls(base, row.logoVariants ?? []),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toAdminGroup(row: GroupRow, techs: TechRow[], base: string | null): AdminGroup {
  return {
    id: row.id,
    name: row.name,
    position: row.position,
    version: row.version,
    technologies: techs
      .filter((tech) => tech.groupId === row.id)
      .map((tech) => toAdminTechnology(tech, base)),
  };
}

/** Columns from a validated input; the logo variants follow from the logo key (TEC-013). */
function inputToColumns(input: TechnologyInput) {
  return {
    name: input.name,
    monogram: input.monogram,
    logoKey: input.logoKey,
    logoVariants: technologyLogoVariants(input.logoKey),
    visible: input.visible,
  };
}

type SettingsState = { display: DisplaySettings; groupsVersion: number; version: number };

/** The settings row, or the defaults with both versions at 0 when there is none (TEC-001, OD-175). */
async function readSettings(db: Executor): Promise<SettingsState> {
  const [row] = await db.select().from(techStackSettings).where(eq(techStackSettings.id, 1));
  if (!row) return { display: { ...DISPLAY_DEFAULTS }, groupsVersion: 0, version: 0 };
  return {
    display: {
      autoScroll: row.autoScroll,
      showNames: row.showNames,
      grayscaleUntilHover: row.grayscaleUntilHover,
      scrollSpeed: row.scrollSpeed,
    },
    groupsVersion: row.groupsVersion,
    version: row.version,
  };
}

async function readAll(db: Executor) {
  return Promise.all([
    db
      .select()
      .from(techStackGroups)
      .orderBy(...groupOrder),
    db
      .select()
      .from(technologies)
      .orderBy(...techOrder),
    readSettings(db),
    readStorageMeta(db),
  ]);
}

/**
 * The visible stack as the public view (TEC-002, TEC-008): every group and technology goes through the one
 * visibility rule; each technology carries its display monogram (TEC-011). The display defaults and no groups when
 * the tables are missing (migration `0012` not applied); never throws for that.
 */
export async function readVisibleTechStack(db: Db): Promise<PublicTechStack> {
  try {
    const [groups, techs, settings, meta] = await readAll(db);
    const nested = groups.map((group) => ({
      ...group,
      technologies: techs.filter((tech) => tech.groupId === group.id),
    }));
    return {
      groups: visibleTechStack(nested).map((group) => ({
        name: group.name,
        items: group.technologies.map((tech) => ({
          name: tech.name,
          monogram: monogramFor(tech),
          logo: logoUrls(meta.publicBaseUrl, tech.logoVariants ?? []),
        })),
      })),
      display: settings.display,
    };
  } catch (error) {
    if (isUndefinedTable(error)) return { groups: [], display: { ...DISPLAY_DEFAULTS } };
    throw error;
  }
}

/** Uncached admin state (TEC-030): every group and technology in order (hidden ones included), settings, versions. */
export async function readAdminTechStack(db: Db): Promise<AdminTechStack> {
  const [groups, techs, settings, meta] = await readAll(db);
  return {
    groups: groups.map((group) => toAdminGroup(group, techs, meta.publicBaseUrl)),
    settings: settings.display,
    groupsVersion: settings.groupsVersion,
    settingsVersion: settings.version,
    storageConfigured: meta.configured,
    storagePublicBaseUrl: meta.publicBaseUrl,
  };
}

/** Uncached admin state of one technology, or null when the id is unknown. */
export async function readAdminTechnology(
  db: Executor,
  id: string,
): Promise<AdminTechnology | null> {
  const [[row], meta] = await Promise.all([
    db.select().from(technologies).where(eq(technologies.id, id)),
    readStorageMeta(db),
  ]);
  return row ? toAdminTechnology(row, meta.publicBaseUrl) : null;
}

/** Uncached admin state of one group with its technologies, or null when the id is unknown. */
export async function readAdminGroup(db: Executor, id: string): Promise<AdminGroup | null> {
  const [[row], techs, meta] = await Promise.all([
    db.select().from(techStackGroups).where(eq(techStackGroups.id, id)),
    db
      .select()
      .from(technologies)
      .where(eq(technologies.groupId, id))
      .orderBy(...techOrder),
    readStorageMeta(db),
  ]);
  return row ? toAdminGroup(row, techs, meta.publicBaseUrl) : null;
}

/** Creates the settings row with the defaults when it is missing (both versions 0). */
async function ensureSettingsRow(tx: Tx): Promise<void> {
  await tx.insert(techStackSettings).values({ id: 1 }).onConflictDoNothing();
}

/**
 * Bumps the group order version and locks the settings row, so group creates, deletes and reorders run one at a
 * time and a reorder based on an older list is refused (TEC-009). Display settings and `updated_at` are kept.
 */
async function bumpGroupsVersion(tx: Tx): Promise<number> {
  await ensureSettingsRow(tx);
  const [row] = await tx
    .update(techStackSettings)
    .set({
      groupsVersion: sql`${techStackSettings.groupsVersion} + 1`,
      updatedAt: sql`${techStackSettings.updatedAt}`,
    })
    .where(eq(techStackSettings.id, 1))
    .returning({ version: techStackSettings.groupsVersion });
  return row!.version;
}

/**
 * Bumps a group's version and locks its row, so creates, moves, deletes and reorders of its technologies run one at
 * a time (TEC-009). The group's `updated_at` is kept (an order change is not a save). Throws `TechStackMissingError`
 * for an unknown group.
 */
async function bumpGroupVersion(tx: Tx, groupId: string): Promise<number> {
  const [row] = await tx
    .update(techStackGroups)
    .set({
      version: sql`${techStackGroups.version} + 1`,
      updatedAt: sql`${techStackGroups.updatedAt}`,
    })
    .where(eq(techStackGroups.id, groupId))
    .returning({ version: techStackGroups.version });
  if (!row) throw new TechStackMissingError();
  return row.version;
}

/**
 * The comparison form of a group name (TEC-006, OD-180): NFC-normalised (a composed and a decomposed "é" are the
 * same name) and lower-cased with the locale-independent Unicode mapping, so "DONNÉES" / "données" and "ФРОНТ" /
 * "фронт" clash whatever the database collation. Caseless scripts such as Bengali compare as typed.
 */
export function groupNameKey(name: string): string {
  return name.normalize("NFC").toLowerCase();
}

/**
 * Throws `GroupNameTakenError` when another group's name folds to the same key. Callers hold the settings row lock,
 * so two concurrent creates or renames cannot both pass the check. The `lower(name)` unique index stays as a
 * second guard for the cases Postgres folds itself.
 */
async function assertGroupNameFree(tx: Tx, name: string, exceptId?: string): Promise<void> {
  const key = groupNameKey(name);
  const rows = await tx
    .select({ id: techStackGroups.id, name: techStackGroups.name })
    .from(techStackGroups);
  if (rows.some((row) => row.id !== exceptId && groupNameKey(row.name) === key)) {
    throw new GroupNameTakenError();
  }
}

/** Locks the settings row (creating it when missing) without changing it: serialises group name checks. */
async function lockSettingsRow(tx: Tx): Promise<void> {
  await ensureSettingsRow(tx);
  await tx
    .select({ id: techStackSettings.id })
    .from(techStackSettings)
    .where(eq(techStackSettings.id, 1))
    .for("update");
}

/** Appends a group at the end (TEC-007) with version 1 and bumps the group order version. */
export async function insertGroup(
  db: Db,
  name: string,
): Promise<{ id: string; groupsVersion: number }> {
  return db.transaction(async (tx) => {
    const groupsVersion = await bumpGroupsVersion(tx);
    await assertGroupNameFree(tx, name);
    const [next] = await tx
      .select({ position: sql<number>`coalesce(max(${techStackGroups.position}) + 1, 0)::int` })
      .from(techStackGroups);
    const [row] = await tx
      .insert(techStackGroups)
      .values({ name, position: next!.position, version: 1 })
      .returning({ id: techStackGroups.id });
    return { id: row!.id, groupsVersion };
  });
}

/** Throws `TechStackMissingError` for an unknown group, else a version conflict (nothing was written). */
async function groupMissOrConflict(db: Executor, id: string): Promise<never> {
  const [row] = await db
    .select({ id: techStackGroups.id })
    .from(techStackGroups)
    .where(eq(techStackGroups.id, id));
  if (!row) throw new TechStackMissingError();
  throw new VersionConflictError();
}

/**
 * Renames a group (TEC-007) when `version` is current, and bumps it. Answers whether the group shows any visible
 * technology (then the site changes). A name another group holds throws the unique violation (`name_taken`).
 */
export async function writeGroupName(
  db: Db,
  id: string,
  name: string,
  version: number,
): Promise<{ hasVisible: boolean }> {
  return db.transaction(async (tx) => {
    await lockSettingsRow(tx);
    await assertGroupNameFree(tx, name, id);
    const [row] = await tx
      .update(techStackGroups)
      .set({ name, version: sql`${techStackGroups.version} + 1` })
      .where(and(eq(techStackGroups.id, id), eq(techStackGroups.version, version)))
      .returning({ id: techStackGroups.id });
    if (!row) return groupMissOrConflict(tx, id);
    const [visible] = await tx
      .select({ id: technologies.id })
      .from(technologies)
      .where(and(eq(technologies.groupId, id), eq(technologies.visible, true)))
      .limit(1);
    return { hasVisible: Boolean(visible) };
  });
}

/**
 * Deletes a group and its technologies (TEC-007, FK cascade) when `version` is current, closes the gap in the group
 * order and bumps the group order version. Answers whether any deleted technology was visible and every key they
 * stored.
 */
export async function removeGroup(
  db: Db,
  id: string,
  version: number,
): Promise<{ visible: boolean; keys: Set<string>; groupsVersion: number }> {
  return db.transaction(async (tx) => {
    const groupsVersion = await bumpGroupsVersion(tx);
    const [group] = await tx
      .select({ version: techStackGroups.version, position: techStackGroups.position })
      .from(techStackGroups)
      .where(eq(techStackGroups.id, id))
      .for("update");
    if (!group) throw new TechStackMissingError();
    if (group.version !== version) throw new VersionConflictError();
    const techs = await tx.select().from(technologies).where(eq(technologies.groupId, id));
    await tx.delete(techStackGroups).where(eq(techStackGroups.id, id));
    await tx
      .update(techStackGroups)
      .set({
        position: sql`${techStackGroups.position} - 1`,
        updatedAt: sql`${techStackGroups.updatedAt}`,
      })
      .where(gt(techStackGroups.position, group.position));
    const keys = new Set(techs.flatMap((tech) => [...technologyKeys(tech)]));
    return { visible: techs.some((tech) => tech.visible), keys, groupsVersion };
  });
}

/** True when `ids` is exactly the `current` id set, each once. */
function sameIdSet(ids: string[], current: string[]): boolean {
  const set = new Set(current);
  return (
    ids.length === set.size && new Set(ids).size === ids.length && ids.every((id) => set.has(id))
  );
}

/**
 * Rewrites the group order (TEC-009): `ids` must be every group exactly once and `version` the current group order
 * version; otherwise a conflict or a mismatch, and nothing changes. Returns the new group order version.
 */
export async function writeGroupOrder(db: Db, ids: string[], version: number): Promise<number> {
  return db.transaction(async (tx) => {
    await ensureSettingsRow(tx);
    const [bumped] = await tx
      .update(techStackSettings)
      .set({
        groupsVersion: sql`${techStackSettings.groupsVersion} + 1`,
        updatedAt: sql`${techStackSettings.updatedAt}`,
      })
      .where(and(eq(techStackSettings.id, 1), eq(techStackSettings.groupsVersion, version)))
      .returning({ version: techStackSettings.groupsVersion });
    if (!bumped) throw new VersionConflictError("The group order changed; reload and try again");
    const rows = await tx.select({ id: techStackGroups.id }).from(techStackGroups);
    if (
      !sameIdSet(
        ids,
        rows.map((r) => r.id),
      )
    ) {
      throw new OrderMismatchError();
    }
    for (const [position, id] of ids.entries()) {
      await tx
        .update(techStackGroups)
        .set({ position, updatedAt: sql`${techStackGroups.updatedAt}` })
        .where(eq(techStackGroups.id, id));
    }
    return bumped.version;
  });
}

/** The next free position at the end of a group. */
async function nextPosition(tx: Tx, groupId: string): Promise<number> {
  const [row] = await tx
    .select({ position: sql<number>`coalesce(max(${technologies.position}) + 1, 0)::int` })
    .from(technologies)
    .where(eq(technologies.groupId, groupId));
  return row!.position;
}

/**
 * Creates a technology at the end of its group (TEC-003, OD-179) with version 1 and bumps the group's version.
 * Throws `TechStackMissingError` for an unknown group.
 */
export async function insertTechnology(
  db: Db,
  input: TechnologyInput,
): Promise<{ id: string; groupVersion: number }> {
  return db.transaction(async (tx) => {
    const groupVersion = await bumpGroupVersion(tx, input.groupId);
    const position = await nextPosition(tx, input.groupId);
    const [row] = await tx
      .insert(technologies)
      .values({ ...inputToColumns(input), groupId: input.groupId, position, version: 1 })
      .returning({ id: technologies.id });
    return { id: row!.id, groupVersion };
  });
}

/** The row's group, visibility and stored keys, for the revalidation decision and the media cleanup of a write. */
export type TechnologyWriteState = {
  groupId: string;
  visible: boolean;
  version: number;
  keys: Set<string>;
};

export async function readTechnologyWriteState(
  db: Executor,
  id: string,
): Promise<TechnologyWriteState | null> {
  const [row] = await db
    .select({
      groupId: technologies.groupId,
      visible: technologies.visible,
      version: technologies.version,
      logoKey: technologies.logoKey,
      logoVariants: technologies.logoVariants,
    })
    .from(technologies)
    .where(eq(technologies.id, id));
  return row
    ? {
        groupId: row.groupId,
        visible: row.visible,
        version: row.version,
        keys: technologyKeys(row),
      }
    : null;
}

/** Throws `TechStackMissingError` for an unknown technology, else a version conflict (nothing was written). */
async function technologyMissOrConflict(db: Executor, id: string): Promise<never> {
  const [row] = await db
    .select({ id: technologies.id })
    .from(technologies)
    .where(eq(technologies.id, id));
  if (!row) throw new TechStackMissingError();
  throw new VersionConflictError();
}

/**
 * Writes every column of a technology (TEC-004) when `version` is current, and bumps it. A changed group moves it
 * to the end of the target group and closes the gap in the old one; both groups' versions are bumped (their rows
 * locked in id order) and returned by group id. Throws `TechStackMissingError` for an unknown technology or target
 * group, `VersionConflictError` for a stale version.
 */
export async function writeTechnology(
  db: Db,
  id: string,
  input: TechnologyInput,
  version: number,
): Promise<{ groupVersions: Record<string, number> }> {
  return db.transaction(async (tx) => {
    const [current] = await tx
      .select({ groupId: technologies.groupId })
      .from(technologies)
      .where(eq(technologies.id, id));
    if (!current) throw new TechStackMissingError();
    if (current.groupId === input.groupId) {
      const [row] = await tx
        .update(technologies)
        .set({ ...inputToColumns(input), version: sql`${technologies.version} + 1` })
        .where(and(eq(technologies.id, id), eq(technologies.version, version)))
        .returning({ id: technologies.id });
      if (!row) return technologyMissOrConflict(tx, id);
      return { groupVersions: {} };
    }
    // A move: lock both groups in a fixed order (no deadlock between two opposite moves), then re-read the row.
    const groupVersions: Record<string, number> = {};
    for (const groupId of [current.groupId, input.groupId].sort()) {
      groupVersions[groupId] = await bumpGroupVersion(tx, groupId);
    }
    const [locked] = await tx
      .select({
        groupId: technologies.groupId,
        position: technologies.position,
        version: technologies.version,
      })
      .from(technologies)
      .where(eq(technologies.id, id))
      .for("update");
    if (!locked) throw new TechStackMissingError();
    if (locked.version !== version || locked.groupId !== current.groupId) {
      throw new VersionConflictError();
    }
    const position = await nextPosition(tx, input.groupId);
    await tx
      .update(technologies)
      .set({
        ...inputToColumns(input),
        groupId: input.groupId,
        position,
        version: sql`${technologies.version} + 1`,
      })
      .where(eq(technologies.id, id));
    await tx
      .update(technologies)
      .set({
        position: sql`${technologies.position} - 1`,
        updatedAt: sql`${technologies.updatedAt}`,
      })
      .where(
        and(eq(technologies.groupId, locked.groupId), gt(technologies.position, locked.position)),
      );
    return { groupVersions };
  });
}

/**
 * Deletes a technology (TEC-005) when `version` is current, closes the gap in its group and bumps the group's
 * version. Returns whether it was visible, the keys it stored and the group's new version.
 */
export async function removeTechnology(
  db: Db,
  id: string,
  version: number,
): Promise<{ visible: boolean; keys: Set<string>; groupId: string; groupVersion: number }> {
  return db.transaction(async (tx) => {
    const [current] = await tx
      .select({ groupId: technologies.groupId })
      .from(technologies)
      .where(eq(technologies.id, id));
    if (!current) throw new TechStackMissingError();
    const groupVersion = await bumpGroupVersion(tx, current.groupId);
    const [row] = await tx
      .delete(technologies)
      .where(
        and(
          eq(technologies.id, id),
          eq(technologies.version, version),
          eq(technologies.groupId, current.groupId),
        ),
      )
      .returning();
    if (!row) return technologyMissOrConflict(tx, id);
    await tx
      .update(technologies)
      .set({
        position: sql`${technologies.position} - 1`,
        updatedAt: sql`${technologies.updatedAt}`,
      })
      .where(and(eq(technologies.groupId, row.groupId), gt(technologies.position, row.position)));
    return {
      visible: row.visible,
      keys: technologyKeys(row),
      groupId: row.groupId,
      groupVersion,
    };
  });
}

/**
 * Rewrites the order of one group's technologies (TEC-009): `ids` must be each of its technologies exactly once
 * and `version` the group's current version; otherwise a conflict or a mismatch, and nothing changes. Returns the
 * group's new version. Throws `TechStackMissingError` for an unknown group.
 */
export async function writeTechnologyOrder(
  db: Db,
  groupId: string,
  ids: string[],
  version: number,
): Promise<number> {
  return db.transaction(async (tx) => {
    const [bumped] = await tx
      .update(techStackGroups)
      .set({
        version: sql`${techStackGroups.version} + 1`,
        updatedAt: sql`${techStackGroups.updatedAt}`,
      })
      .where(and(eq(techStackGroups.id, groupId), eq(techStackGroups.version, version)))
      .returning({ version: techStackGroups.version });
    if (!bumped) return groupMissOrConflict(tx, groupId);
    const rows = await tx
      .select({ id: technologies.id })
      .from(technologies)
      .where(eq(technologies.groupId, groupId));
    if (
      !sameIdSet(
        ids,
        rows.map((r) => r.id),
      )
    ) {
      throw new OrderMismatchError();
    }
    for (const [position, id] of ids.entries()) {
      await tx
        .update(technologies)
        .set({ position, updatedAt: sql`${technologies.updatedAt}` })
        .where(eq(technologies.id, id));
    }
    return bumped.version;
  });
}

/**
 * Writes the display settings (TEC-010) when `version` is the current settings version (0 before the first save),
 * creating the row on first use, and bumps it. Returns the values and the version this write stored (`RETURNING`),
 * never a later read, so a save that lands right after cannot pair its values with this version.
 */
export async function writeDisplaySettings(
  db: Db,
  settings: DisplaySettings,
  version: number,
): Promise<{ settings: DisplaySettings; version: number }> {
  return db.transaction(async (tx) => {
    await ensureSettingsRow(tx);
    const [row] = await tx
      .update(techStackSettings)
      .set({ ...settings, version: sql`${techStackSettings.version} + 1` })
      .where(and(eq(techStackSettings.id, 1), eq(techStackSettings.version, version)))
      .returning();
    if (!row) throw new VersionConflictError("The display settings changed; reload and try again");
    return {
      settings: {
        autoScroll: row.autoScroll,
        showNames: row.showNames,
        grayscaleUntilHover: row.grayscaleUntilHover,
        scrollSpeed: row.scrollSpeed,
      },
      version: row.version,
    };
  });
}
