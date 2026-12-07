import { and, asc, eq, sql } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { education, educationOrder, siteSettings, type MediaVariant } from "@/server/db/schema";
import { VersionConflictError } from "@/server/errors";
import { mediaUrl } from "@/shared/lib/rich-text/media";
import { visibleEducation } from "../lib/visibility";
import {
  educationLogoVariants,
  type AdminEducation,
  type AdminEducationList,
  type EducationInput,
  type EducationLogo,
  type PublicEducation,
} from "../schemas/education";
import { isUndefinedTable } from "./errors";
import { educationEntryKeys } from "./key-references";

type Row = typeof education.$inferSelect;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Executor = Db | Tx;

/** The id is unknown (the service answers `not_found`). */
export class EducationMissingError extends Error {
  constructor() {
    super("Education entry not found");
    this.name = "EducationMissingError";
  }
}

const listOrder = [asc(education.position), asc(education.createdAt)] as const;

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

/** The `-w128` and `-w256` URLs of a stored logo (EDU-021), or null without a logo or a safe media base. */
function logoUrls(base: string | null, variants: MediaVariant[]): EducationLogo | null {
  const bySize = (width: number) => variants.find((v) => v.width === width);
  const small = bySize(128);
  const large = bySize(256);
  if (!small || !large) return null;
  const url = mediaUrl(base, small.key);
  const url2x = mediaUrl(base, large.key);
  return url && url2x ? { url, url2x } : null;
}

/** The allow-listed public view of a row (EDU-002, EDU-021): no id, version, timestamps or upload keys. */
function toPublic(row: Row, base: string | null): PublicEducation {
  return {
    type: row.type,
    degree: row.degree,
    institution: row.institution,
    location: row.location,
    startYear: row.startYear,
    endYear: row.endYear,
    result: row.result,
    logo: logoUrls(base, row.logoVariants ?? []),
  };
}

function toAdmin(row: Row, base: string | null): AdminEducation {
  return {
    id: row.id,
    type: row.type,
    degree: row.degree,
    institution: row.institution,
    location: row.location,
    startYear: row.startYear,
    endYear: row.endYear,
    result: row.result,
    logoKey: row.logoKey,
    visible: row.visible,
    position: row.position,
    version: row.version,
    logo: logoUrls(base, row.logoVariants ?? []),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Columns from a validated input; the logo variants follow from the logo key (EDU-011). */
function inputToColumns(input: EducationInput) {
  return {
    type: input.type,
    degree: input.degree,
    institution: input.institution,
    location: input.location,
    startYear: input.startYear,
    endYear: input.endYear,
    result: input.result,
    logoKey: input.logoKey,
    logoVariants: educationLogoVariants(input.logoKey),
    visible: input.visible,
  };
}

/**
 * The visible entries in `position` order as the public view (EDU-002, EDU-008): every row goes through the one
 * visibility rule. An empty list when the table is missing (migration `0011` not applied); never throws for that.
 */
export async function readVisibleEducation(db: Db): Promise<PublicEducation[]> {
  try {
    const [rows, meta] = await Promise.all([
      db
        .select()
        .from(education)
        .orderBy(...listOrder),
      readStorageMeta(db),
    ]);
    return visibleEducation(rows).map((row) => toPublic(row, meta.publicBaseUrl));
  } catch (error) {
    if (isUndefinedTable(error)) return [];
    throw error;
  }
}

async function readOrderVersion(db: Executor): Promise<number> {
  const [row] = await db.select({ version: educationOrder.version }).from(educationOrder);
  return row?.version ?? 0;
}

/** Uncached admin list (EDU-030): every entry in order, hidden ones included. */
export async function readAdminEducationList(db: Db): Promise<AdminEducationList> {
  const [rows, orderVersion, meta] = await Promise.all([
    db
      .select()
      .from(education)
      .orderBy(...listOrder),
    readOrderVersion(db),
    readStorageMeta(db),
  ]);
  return {
    items: rows.map((row) => toAdmin(row, meta.publicBaseUrl)),
    orderVersion,
    storageConfigured: meta.configured,
    storagePublicBaseUrl: meta.publicBaseUrl,
  };
}

/** Uncached admin state of one entry, or null when the id is unknown. */
export async function readAdminEducation(db: Executor, id: string): Promise<AdminEducation | null> {
  const [[row], meta] = await Promise.all([
    db.select().from(education).where(eq(education.id, id)),
    readStorageMeta(db),
  ]);
  return row ? toAdmin(row, meta.publicBaseUrl) : null;
}

/**
 * Bumps the order version (creating the row on first use) and locks it, so structural changes (create, delete) and
 * reorders run one at a time and a reorder based on an older list is refused (EDU-007).
 */
async function bumpOrderVersion(tx: Tx): Promise<number> {
  const [row] = await tx
    .insert(educationOrder)
    .values({ id: 1, version: 1 })
    .onConflictDoUpdate({
      target: educationOrder.id,
      set: { version: sql`${educationOrder.version} + 1` },
    })
    .returning({ version: educationOrder.version });
  return row!.version;
}

/** Creates an entry at the top of the order (EDU-003, OD-164): the others move down one place. */
export async function insertEducation(
  db: Db,
  input: EducationInput,
): Promise<{ id: string; orderVersion: number }> {
  return db.transaction(async (tx) => {
    const orderVersion = await bumpOrderVersion(tx);
    // Position-only writes keep `updated_at` (the last save, EDU-077): `$onUpdate` would stamp every row.
    await tx
      .update(education)
      .set({ position: sql`${education.position} + 1`, updatedAt: sql`${education.updatedAt}` });
    const [row] = await tx
      .insert(education)
      .values({ ...inputToColumns(input), position: 0, version: 1 })
      .returning({ id: education.id });
    return { id: row!.id, orderVersion };
  });
}

/** The row's visibility and stored keys, for the revalidation decision and the media cleanup of a write. */
export type EducationWriteState = { visible: boolean; version: number; keys: Set<string> };

export async function readWriteState(
  db: Executor,
  id: string,
): Promise<EducationWriteState | null> {
  const [row] = await db
    .select({
      visible: education.visible,
      version: education.version,
      logoKey: education.logoKey,
      logoVariants: education.logoVariants,
    })
    .from(education)
    .where(eq(education.id, id));
  return row ? { visible: row.visible, version: row.version, keys: educationEntryKeys(row) } : null;
}

/** Throws `EducationMissingError` for an unknown id, else a version conflict (nothing was written). */
async function missOrConflict(db: Executor, id: string): Promise<never> {
  const [row] = await db.select({ id: education.id }).from(education).where(eq(education.id, id));
  if (!row) throw new EducationMissingError();
  throw new VersionConflictError();
}

/** Writes every column of an entry (EDU-004) when `version` is current, and bumps it. */
export async function writeEducation(
  db: Db,
  id: string,
  input: EducationInput,
  version: number,
): Promise<void> {
  const [row] = await db
    .update(education)
    .set({ ...inputToColumns(input), version: sql`${education.version} + 1` })
    .where(and(eq(education.id, id), eq(education.version, version)))
    .returning({ id: education.id });
  if (!row) await missOrConflict(db, id);
}

/**
 * Deletes an entry (EDU-005) when `version` is current, closes the gap in `position` and bumps the order version.
 * Returns whether it was visible and the keys it stored.
 */
export async function removeEducation(
  db: Db,
  id: string,
  version: number,
): Promise<{ visible: boolean; keys: Set<string>; orderVersion: number }> {
  return db.transaction(async (tx) => {
    const orderVersion = await bumpOrderVersion(tx);
    const [row] = await tx
      .delete(education)
      .where(and(eq(education.id, id), eq(education.version, version)))
      .returning();
    if (!row) return missOrConflict(tx, id);
    await tx
      .update(education)
      .set({ position: sql`${education.position} - 1`, updatedAt: sql`${education.updatedAt}` })
      .where(sql`${education.position} > ${row.position}`);
    return { visible: row.visible, keys: educationEntryKeys(row), orderVersion };
  });
}

/**
 * Rewrites the order (EDU-007): `ids` must be every entry exactly once and `version` the current order version;
 * otherwise a conflict, and nothing changes. Returns the new order version.
 */
export async function writeEducationOrder(db: Db, ids: string[], version: number): Promise<number> {
  return db.transaction(async (tx) => {
    const [bumped] =
      version === 0
        ? await tx
            .insert(educationOrder)
            .values({ id: 1, version: 1 })
            .onConflictDoNothing()
            .returning({ version: educationOrder.version })
        : await tx
            .update(educationOrder)
            .set({ version: sql`${educationOrder.version} + 1` })
            .where(and(eq(educationOrder.id, 1), eq(educationOrder.version, version)))
            .returning({ version: educationOrder.version });
    if (!bumped) throw new VersionConflictError("The order changed; reload and try again");
    const rows = await tx.select({ id: education.id }).from(education);
    const current = new Set(rows.map((r) => r.id));
    if (
      ids.length !== current.size ||
      new Set(ids).size !== ids.length ||
      !ids.every((id) => current.has(id))
    ) {
      throw new VersionConflictError("The entries changed; reload and try again");
    }
    for (const [position, id] of ids.entries()) {
      await tx
        .update(education)
        .set({ position, updatedAt: sql`${education.updatedAt}` })
        .where(eq(education.id, id));
    }
    return bumped.version;
  });
}
