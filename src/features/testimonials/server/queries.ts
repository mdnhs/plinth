import { and, asc, eq, sql } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import {
  siteSettings,
  testimonials,
  testimonialsOrder,
  type MediaVariant,
} from "@/server/db/schema";
import { VersionConflictError } from "@/server/errors";
import { mediaUrl } from "@/shared/lib/rich-text/media";
import { initialsFor, roleLine } from "../lib/format";
import { visibleTestimonials } from "../lib/visibility";
import {
  testimonialAvatarVariants,
  type AdminTestimonial,
  type AdminTestimonials,
  type PublicTestimonial,
  type TestimonialAvatar,
  type TestimonialInput,
} from "../schemas/testimonials";
import { isUndefinedTable } from "./errors";
import { testimonialKeys } from "./key-references";

type Row = typeof testimonials.$inferSelect;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Executor = Db | Tx;

/** The id is unknown (the service answers `not_found`). */
export class TestimonialMissingError extends Error {
  constructor() {
    super("Testimonial not found");
    this.name = "TestimonialMissingError";
  }
}

/** A reorder whose ids are not the current set exactly once (TST-007; the service answers `order_mismatch`). */
export class OrderMismatchError extends Error {
  constructor() {
    super("The testimonials changed; reload and try again");
    this.name = "OrderMismatchError";
  }
}

const listOrder = [asc(testimonials.position), asc(testimonials.createdAt)] as const;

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

/** The `-w128` and `-w256` URLs of a stored photo (TST-021), or null without a photo or a safe media base. */
function avatarUrls(base: string | null, variants: MediaVariant[]): TestimonialAvatar | null {
  const bySize = (width: number) => variants.find((v) => v.width === width);
  const small = bySize(128);
  const large = bySize(256);
  if (!small || !large) return null;
  const url = mediaUrl(base, small.key);
  const url2x = mediaUrl(base, large.key);
  return url && url2x ? { url, url2x } : null;
}

/** The allow-listed public view of a row (TST-002): no id, version, timestamps or upload keys. */
function toPublic(row: Row, base: string | null): PublicTestimonial {
  return {
    quote: row.quote,
    name: row.authorName,
    role: row.authorRole,
    company: row.company,
    roleLine: roleLine(row),
    initials: initialsFor(row),
    avatar: avatarUrls(base, row.avatarVariants ?? []),
  };
}

function toAdmin(row: Row, base: string | null): AdminTestimonial {
  return {
    id: row.id,
    quote: row.quote,
    authorName: row.authorName,
    authorRole: row.authorRole,
    company: row.company,
    initials: row.initials,
    avatarKey: row.avatarKey,
    visible: row.visible,
    position: row.position,
    version: row.version,
    avatar: avatarUrls(base, row.avatarVariants ?? []),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Columns from a validated input; the photo variants follow from the photo key (TST-011). */
function inputToColumns(input: TestimonialInput) {
  return {
    quote: input.quote,
    authorName: input.authorName,
    authorRole: input.authorRole,
    company: input.company,
    initials: input.initials,
    avatarKey: input.avatarKey,
    avatarVariants: testimonialAvatarVariants(input.avatarKey),
    visible: input.visible,
  };
}

/**
 * The visible testimonials in `position` order as the public view (TST-002, TST-008): every row goes through the one
 * visibility rule. An empty list when the table is missing (migration not applied); never throws for that.
 */
export async function readVisibleTestimonials(db: Db): Promise<PublicTestimonial[]> {
  try {
    const [rows, meta] = await Promise.all([
      db
        .select()
        .from(testimonials)
        .orderBy(...listOrder),
      readStorageMeta(db),
    ]);
    return visibleTestimonials(rows).map((row) => toPublic(row, meta.publicBaseUrl));
  } catch (error) {
    if (isUndefinedTable(error)) return [];
    throw error;
  }
}

async function readOrderVersion(db: Executor): Promise<number> {
  const [row] = await db.select({ version: testimonialsOrder.version }).from(testimonialsOrder);
  return row?.version ?? 0;
}

/** Uncached admin list (TST-030): every testimonial in order, hidden ones included. */
export async function readAdminTestimonials(db: Db): Promise<AdminTestimonials> {
  const [rows, orderVersion, meta] = await Promise.all([
    db
      .select()
      .from(testimonials)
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

/** Uncached admin state of one testimonial, or null when the id is unknown. */
export async function readAdminTestimonial(
  db: Executor,
  id: string,
): Promise<AdminTestimonial | null> {
  const [[row], meta] = await Promise.all([
    db.select().from(testimonials).where(eq(testimonials.id, id)),
    readStorageMeta(db),
  ]);
  return row ? toAdmin(row, meta.publicBaseUrl) : null;
}

/**
 * Bumps the order version (creating the row on first use) and locks it, so structural changes (create, delete) and
 * reorders run one at a time and a reorder based on an older list is refused (TST-007).
 */
async function bumpOrderVersion(tx: Tx): Promise<number> {
  const [row] = await tx
    .insert(testimonialsOrder)
    .values({ id: 1, version: 1 })
    .onConflictDoUpdate({
      target: testimonialsOrder.id,
      set: { version: sql`${testimonialsOrder.version} + 1` },
    })
    .returning({ version: testimonialsOrder.version });
  return row!.version;
}

/** Creates a testimonial at the top of the order (TST-003, OD-164): the others move down one place. */
export async function insertTestimonial(
  db: Db,
  input: TestimonialInput,
): Promise<{ id: string; orderVersion: number }> {
  return db.transaction(async (tx) => {
    const orderVersion = await bumpOrderVersion(tx);
    // Position-only writes keep `updated_at` (the last save, TST-007): `$onUpdate` would stamp every row.
    await tx.update(testimonials).set({
      position: sql`${testimonials.position} + 1`,
      updatedAt: sql`${testimonials.updatedAt}`,
    });
    const [row] = await tx
      .insert(testimonials)
      .values({ ...inputToColumns(input), position: 0, version: 1 })
      .returning({ id: testimonials.id });
    return { id: row!.id, orderVersion };
  });
}

/** The row's visibility, version and stored keys, for the revalidation decision and the media cleanup of a write. */
export type TestimonialWriteState = { visible: boolean; version: number; keys: Set<string> };

export async function readWriteState(
  db: Executor,
  id: string,
): Promise<TestimonialWriteState | null> {
  const [row] = await db
    .select({
      visible: testimonials.visible,
      version: testimonials.version,
      avatarKey: testimonials.avatarKey,
      avatarVariants: testimonials.avatarVariants,
    })
    .from(testimonials)
    .where(eq(testimonials.id, id));
  return row ? { visible: row.visible, version: row.version, keys: testimonialKeys(row) } : null;
}

/** Throws `TestimonialMissingError` for an unknown id, else a version conflict (nothing was written). */
async function missOrConflict(db: Executor, id: string): Promise<never> {
  const [row] = await db
    .select({ id: testimonials.id })
    .from(testimonials)
    .where(eq(testimonials.id, id));
  if (!row) throw new TestimonialMissingError();
  throw new VersionConflictError();
}

/** Writes every column of a testimonial (TST-004) when `version` is current, and bumps it. */
export async function writeTestimonial(
  db: Db,
  id: string,
  input: TestimonialInput,
  version: number,
): Promise<void> {
  const [row] = await db
    .update(testimonials)
    .set({ ...inputToColumns(input), version: sql`${testimonials.version} + 1` })
    .where(and(eq(testimonials.id, id), eq(testimonials.version, version)))
    .returning({ id: testimonials.id });
  if (!row) await missOrConflict(db, id);
}

/**
 * Deletes a testimonial (TST-005) when `version` is current, closes the gap in `position` and bumps the order
 * version. Returns whether it was visible, the keys it stored and the new order version.
 */
export async function removeTestimonial(
  db: Db,
  id: string,
  version: number,
): Promise<{ visible: boolean; keys: Set<string>; orderVersion: number }> {
  return db.transaction(async (tx) => {
    const orderVersion = await bumpOrderVersion(tx);
    const [row] = await tx
      .delete(testimonials)
      .where(and(eq(testimonials.id, id), eq(testimonials.version, version)))
      .returning();
    if (!row) return missOrConflict(tx, id);
    await tx
      .update(testimonials)
      .set({
        position: sql`${testimonials.position} - 1`,
        updatedAt: sql`${testimonials.updatedAt}`,
      })
      .where(sql`${testimonials.position} > ${row.position}`);
    return { visible: row.visible, keys: testimonialKeys(row), orderVersion };
  });
}

/**
 * Rewrites the order (TST-007): `version` must be the current order version (`VersionConflictError` otherwise) and
 * `ids` every testimonial exactly once (`OrderMismatchError` otherwise); either way nothing changes. Returns the new
 * order version.
 */
export async function writeTestimonialsOrder(
  db: Db,
  ids: string[],
  version: number,
): Promise<number> {
  return db.transaction(async (tx) => {
    const [bumped] =
      version === 0
        ? await tx
            .insert(testimonialsOrder)
            .values({ id: 1, version: 1 })
            .onConflictDoNothing()
            .returning({ version: testimonialsOrder.version })
        : await tx
            .update(testimonialsOrder)
            .set({ version: sql`${testimonialsOrder.version} + 1` })
            .where(and(eq(testimonialsOrder.id, 1), eq(testimonialsOrder.version, version)))
            .returning({ version: testimonialsOrder.version });
    if (!bumped) throw new VersionConflictError("The order changed; reload and try again");
    const rows = await tx.select({ id: testimonials.id }).from(testimonials);
    const current = new Set(rows.map((r) => r.id));
    if (
      ids.length !== current.size ||
      new Set(ids).size !== ids.length ||
      !ids.every((id) => current.has(id))
    ) {
      throw new OrderMismatchError();
    }
    for (const [position, id] of ids.entries()) {
      await tx
        .update(testimonials)
        .set({ position, updatedAt: sql`${testimonials.updatedAt}` })
        .where(eq(testimonials.id, id));
    }
    return bumped.version;
  });
}
