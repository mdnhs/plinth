import { and, asc, eq, ne, sql } from "drizzle-orm";
import { isUploadKeyReferencedAnywhere } from "@/features/storage";
import type { Db } from "@/server/db/client";
import {
  experience,
  experienceOrder,
  experienceSlugRedirect,
  siteSettings,
  type ExperienceMediaVariant,
  type ExperienceSnapshotRow,
} from "@/server/db/schema";
import { VersionConflictError } from "@/server/errors";
import { mediaUrl, safeMediaBase } from "@/shared/lib/rich-text/media";
import { toPlainText } from "@/shared/lib/rich-text/plain-text";
import { RICH_TEXT_MAX_CHARS } from "@/shared/lib/rich-text/schema";
import type {
  AdminExperience,
  AdminExperienceList,
  ExperienceCreateInput,
  ExperienceEditable,
  PublicExperience,
  PublicMediaVariant,
} from "../schemas/experience";
import { ExperienceNotFoundError, SlugTakenError } from "./errors";
import { slugFromCompany } from "./slug";

type Row = typeof experience.$inferSelect;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Executor = Db | Tx;

function isUndefinedTable(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const record = error as { code?: unknown; cause?: unknown };
  if (record.code === "42P01") return true;
  return Boolean(
    record.cause &&
    typeof record.cause === "object" &&
    (record.cause as { code?: unknown }).code === "42P01",
  );
}

function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const record = error as { code?: unknown; cause?: unknown };
  if (record.code === "23505") return true;
  return Boolean(
    record.cause &&
    typeof record.cause === "object" &&
    (record.cause as { code?: unknown }).code === "23505",
  );
}

/** The committed columns of a row as an editable snapshot. */
function rowToSnapshot(row: Row): ExperienceSnapshotRow {
  return {
    slug: row.slug,
    role: row.role,
    company: row.company,
    location: row.location,
    employmentType: row.employmentType,
    startMonth: row.startMonth,
    endMonth: row.endMonth,
    isCurrent: row.isCurrent,
    logoKey: row.logoKey,
    logoVariants: row.logoVariants ?? [],
    summary: row.summary,
    details: row.details,
    skills: row.skills ?? [],
    gallery: row.gallery ?? [],
    metaTitle: row.metaTitle,
    metaDescription: row.metaDescription,
    ogImageKey: row.ogImageKey,
    showOnHomepage: row.showOnHomepage,
    showDetailsLink: row.showDetailsLink,
  };
}

/** Published (or committed) columns from an editable payload; `detailsText` is derived (RTE-022). */
function snapshotToColumns(input: ExperienceEditable | ExperienceSnapshotRow) {
  return {
    slug: input.slug,
    role: input.role,
    company: input.company,
    location: input.location,
    employmentType: input.employmentType,
    startMonth: input.startMonth,
    endMonth: input.isCurrent ? null : input.endMonth,
    isCurrent: input.isCurrent,
    logoKey: input.logoKey,
    logoVariants: input.logoVariants,
    summary: input.summary,
    details: input.details,
    detailsText: toPlainText(input.details, RICH_TEXT_MAX_CHARS),
    skills: input.skills,
    gallery: input.gallery,
    metaTitle: input.metaTitle,
    metaDescription: input.metaDescription,
    ogImageKey: input.ogImageKey,
    showOnHomepage: input.showOnHomepage,
    showDetailsLink: input.showDetailsLink,
  };
}

function editingOf(row: Row): ExperienceSnapshotRow {
  return row.draft ?? rowToSnapshot(row);
}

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

function publicVariants(
  base: string | null,
  variants: ExperienceMediaVariant[],
): PublicMediaVariant[] {
  return variants.flatMap((variant) => {
    const url = mediaUrl(base, variant.key);
    return url ? [{ url, width: variant.width, height: variant.height }] : [];
  });
}

/**
 * Published columns with resolved media URLs (EXP-002). No draft value is read; media appear only as public URLs
 * (which contain the object key, as every public R2 URL does), never as bare key fields.
 */
function toPublicExperience(row: Row, base: string | null): PublicExperience {
  const logoUrl = row.logoKey ? mediaUrl(base, row.logoKey) : null;
  return {
    id: row.id,
    slug: row.slug,
    role: row.role,
    company: row.company,
    location: row.location,
    employmentType: row.employmentType,
    startMonth: row.startMonth ?? "",
    endMonth: row.isCurrent ? null : row.endMonth,
    isCurrent: row.isCurrent,
    logo: logoUrl ? { url: logoUrl, variants: publicVariants(base, row.logoVariants ?? []) } : null,
    summary: row.summary,
    details: row.details,
    detailsText: row.detailsText,
    skills: row.skills ?? [],
    gallery: (row.gallery ?? []).flatMap((item) => {
      const url = mediaUrl(base, item.key);
      return url
        ? [
            {
              id: item.id,
              url,
              variants: publicVariants(base, item.variants),
              width: item.width,
              height: item.height,
              caption: item.caption,
            },
          ]
        : [];
    }),
    metaTitle: row.metaTitle,
    metaDescription: row.metaDescription,
    ogImageUrl: row.ogImageKey ? mediaUrl(base, row.ogImageKey) : null,
    showOnHomepage: row.showOnHomepage,
    showDetailsLink: row.showDetailsLink,
    mediaBaseUrl: safeMediaBase(base),
    publishedAt: (row.publishedAt ?? row.updatedAt).toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

const publicOrder = [asc(experience.position), asc(experience.createdAt)] as const;

/** Published roles in public order (EXP-002, OD-99); an empty list when the table is missing. */
export async function readPublishedExperience(db: Db): Promise<PublicExperience[]> {
  try {
    const [rows, meta] = await Promise.all([
      db
        .select()
        .from(experience)
        .where(eq(experience.status, "published"))
        .orderBy(...publicOrder),
      readStorageMeta(db),
    ]);
    return rows
      .filter((row) => row.startMonth)
      .map((row) => toPublicExperience(row, meta.publicBaseUrl));
  } catch (error) {
    if (isUndefinedTable(error)) return [];
    throw error;
  }
}

/**
 * One published role by its current slug, `{ redirectTo }` for an old slug of a published role (EXP-007), or null
 * (unknown, unpublished, or the table is missing).
 */
export async function readPublishedExperienceBySlug(
  db: Db,
  slug: string,
): Promise<PublicExperience | { redirectTo: string } | null> {
  try {
    const [row] = await db
      .select()
      .from(experience)
      .where(and(eq(experience.slug, slug), eq(experience.status, "published")));
    if (row?.startMonth) {
      const meta = await readStorageMeta(db);
      return toPublicExperience(row, meta.publicBaseUrl);
    }
    const [redirect] = await db
      .select({ slug: experience.slug })
      .from(experienceSlugRedirect)
      .innerJoin(experience, eq(experience.id, experienceSlugRedirect.experienceId))
      .where(and(eq(experienceSlugRedirect.oldSlug, slug), eq(experience.status, "published")));
    return redirect && redirect.slug !== slug ? { redirectTo: redirect.slug } : null;
  } catch (error) {
    if (isUndefinedTable(error)) return null;
    throw error;
  }
}

async function readOrderVersion(db: Executor): Promise<number> {
  const [row] = await db.select({ version: experienceOrder.version }).from(experienceOrder);
  return row?.version ?? 0;
}

/** Uncached admin list (EXP-030): every role in order, display values from the draft when there is one. */
export async function readAdminExperienceList(db: Db): Promise<AdminExperienceList> {
  const [rows, orderVersion, meta] = await Promise.all([
    db
      .select()
      .from(experience)
      .orderBy(...publicOrder),
    readOrderVersion(db),
    readStorageMeta(db),
  ]);
  return {
    items: rows.map((row) => {
      const editing = editingOf(row);
      return {
        id: row.id,
        slug: row.slug,
        status: row.status,
        position: row.position,
        role: editing.role,
        company: editing.company,
        location: editing.location,
        startMonth: editing.startMonth,
        endMonth: editing.endMonth,
        isCurrent: editing.isCurrent,
        logoKey: editing.logoKey,
        logoVariants: editing.logoVariants,
        hasDraft: row.draft !== null,
        // The live detail page's switch (View on site, EXP-031): the committed column, not the draft.
        showDetailsLink: row.showDetailsLink,
        version: row.version,
        publishedAt: row.publishedAt,
        draftUpdatedAt: row.draftUpdatedAt,
        updatedAt: row.updatedAt,
      };
    }),
    orderVersion,
    storagePublicBaseUrl: meta.publicBaseUrl,
    storageConfigured: meta.configured,
  };
}

/** Uncached admin state of one role (EXP-034), or null when the id is unknown. */
export async function readAdminExperience(
  db: Executor,
  id: string,
): Promise<AdminExperience | null> {
  const [[row], meta] = await Promise.all([
    db.select().from(experience).where(eq(experience.id, id)),
    readStorageMeta(db),
  ]);
  if (!row) return null;
  return {
    id: row.id,
    status: row.status,
    editing: editingOf(row),
    published: rowToSnapshot(row),
    hasDraft: row.draft !== null,
    version: row.version,
    position: row.position,
    publishedAt: row.publishedAt,
    draftUpdatedAt: row.draftUpdatedAt,
    updatedAt: row.updatedAt,
    storagePublicBaseUrl: meta.publicBaseUrl,
    storageConfigured: meta.configured,
  };
}

async function mustRead(db: Executor, id: string): Promise<AdminExperience> {
  const state = await readAdminExperience(db, id);
  if (!state) throw new ExperienceNotFoundError();
  return state;
}

/**
 * Bumps the order version (creating the row on first use) and locks it, so structural changes (create, duplicate,
 * delete, move to top) and reorders run one at a time and a reorder based on an older list is refused (EXP-008).
 */
async function bumpOrderVersion(tx: Tx): Promise<number> {
  const [row] = await tx
    .insert(experienceOrder)
    .values({ id: 1, version: 1 })
    .onConflictDoUpdate({
      target: experienceOrder.id,
      set: { version: sql`${experienceOrder.version} + 1` },
    })
    .returning({ version: experienceOrder.version });
  return row!.version;
}

/** Every slug in use: live slugs, slugs in drafts and old (redirecting) slugs. */
async function takenSlugs(tx: Executor): Promise<Set<string>> {
  const [rows, redirects] = await Promise.all([
    tx.select({ slug: experience.slug, draft: experience.draft }).from(experience),
    tx.select({ slug: experienceSlugRedirect.oldSlug }).from(experienceSlugRedirect),
  ]);
  const taken = new Set<string>();
  for (const row of rows) {
    taken.add(row.slug);
    if (row.draft?.slug) taken.add(row.draft.slug);
  }
  for (const redirect of redirects) taken.add(redirect.slug);
  return taken;
}

async function liveSlugUsedByOther(
  tx: Executor,
  slug: string,
  id: string | null,
): Promise<boolean> {
  const rows = await tx
    .select({ id: experience.id })
    .from(experience)
    .where(id ? and(eq(experience.slug, slug), ne(experience.id, id)) : eq(experience.slug, slug));
  return rows.length > 0;
}

async function insertRow(tx: Tx, values: typeof experience.$inferInsert): Promise<Row> {
  try {
    const [row] = await tx.insert(experience).values(values).returning();
    return row!;
  } catch (error) {
    if (isUniqueViolation(error)) throw new SlugTakenError(values.slug);
    throw error;
  }
}

/**
 * Creates a role as a draft (EXP-003): a unique slug (the given one, or generated from the company), placed before
 * the first role that started earlier (OD-99). Nothing public changes.
 */
export async function insertExperience(
  db: Db,
  input: ExperienceCreateInput,
): Promise<AdminExperience> {
  const id = await db.transaction(async (tx) => {
    await bumpOrderVersion(tx);
    const taken = await takenSlugs(tx);
    let slug = input.slug;
    if (slug) {
      if (await liveSlugUsedByOther(tx, slug, null)) throw new SlugTakenError(slug);
    } else {
      slug = slugFromCompany(input.company, taken);
    }
    const rows = await tx
      .select({
        id: experience.id,
        position: experience.position,
        startMonth: experience.startMonth,
        draft: experience.draft,
      })
      .from(experience)
      .orderBy(...publicOrder);
    let position = rows.length > 0 ? Math.max(...rows.map((r) => r.position)) + 1 : 0;
    if (input.startMonth) {
      const later = rows.find((r) => {
        const start = r.draft ? r.draft.startMonth : r.startMonth;
        return start !== null && start < input.startMonth!;
      });
      if (later) {
        position = later.position;
        await tx
          .update(experience)
          .set({
            position: sql`${experience.position} + 1`,
            updatedAt: sql`${experience.updatedAt}`,
          })
          .where(sql`${experience.position} >= ${position}`);
      }
    }
    const row = await insertRow(tx, {
      ...snapshotToColumns({ ...input, slug }),
      status: "draft",
      position,
      draft: null,
      version: 1,
    });
    return row.id;
  });
  return mustRead(db, id);
}

/** Throws not-found for an unknown id, else a version conflict (nothing was written). */
async function missOrConflict(db: Executor, id: string): Promise<never> {
  const [row] = await db
    .select({ id: experience.id })
    .from(experience)
    .where(eq(experience.id, id));
  if (!row) throw new ExperienceNotFoundError();
  throw new VersionConflictError();
}

/** Saves the draft only (EXP-003): published columns stay as they are. */
export async function writeExperienceDraft(
  db: Db,
  id: string,
  input: ExperienceEditable,
  version: number,
): Promise<AdminExperience> {
  const [row] = await db
    .update(experience)
    .set({ draft: input, draftUpdatedAt: new Date(), version: sql`${experience.version} + 1` })
    .where(and(eq(experience.id, id), eq(experience.version, version)))
    .returning({ id: experience.id });
  if (!row) return missOrConflict(db, id);
  return mustRead(db, id);
}

/**
 * Publishes (EXP-004): copies the payload to the columns, clears the draft, sets `published`. A changed slug of a
 * role that was ever published keeps the old slug as a redirect (EXP-007); turning "current" on moves the role to
 * the top once (OD-99).
 */
export async function writePublishedExperience(
  db: Db,
  id: string,
  input: ExperienceEditable,
  version: number,
): Promise<AdminExperience> {
  await db.transaction(async (tx) => {
    const [row] = await tx.select().from(experience).where(eq(experience.id, id)).for("update");
    if (!row) throw new ExperienceNotFoundError();
    if (row.version !== version) throw new VersionConflictError();
    if (input.slug !== row.slug) {
      if (await liveSlugUsedByOther(tx, input.slug, id)) throw new SlugTakenError(input.slug);
      if (row.publishedAt) {
        await tx
          .insert(experienceSlugRedirect)
          .values({ oldSlug: row.slug, experienceId: id })
          .onConflictDoUpdate({
            target: experienceSlugRedirect.oldSlug,
            set: { experienceId: id },
          });
      }
      // The new slug is live now; an old redirect with that name would never be reached.
      await tx.delete(experienceSlugRedirect).where(eq(experienceSlugRedirect.oldSlug, input.slug));
    }
    let position = row.position;
    if (input.isCurrent && !(row.status === "published" && row.isCurrent)) {
      await bumpOrderVersion(tx);
      const [top] = await tx
        .select({ min: sql<number>`coalesce(min(${experience.position}), 0)` })
        .from(experience);
      position = Math.min(row.position, Number(top?.min ?? 0) - 1);
    }
    try {
      await tx
        .update(experience)
        .set({
          ...snapshotToColumns(input),
          status: "published",
          position,
          draft: null,
          draftUpdatedAt: null,
          publishedAt: new Date(),
          version: sql`${experience.version} + 1`,
        })
        .where(eq(experience.id, id));
    } catch (error) {
      if (isUniqueViolation(error)) throw new SlugTakenError(input.slug);
      throw error;
    }
  });
  return mustRead(db, id);
}

/** Discards the draft (EXP-005); the committed columns stay. */
export async function clearExperienceDraft(
  db: Db,
  id: string,
  version: number,
): Promise<AdminExperience> {
  const [row] = await db
    .update(experience)
    .set({ draft: null, draftUpdatedAt: null, version: sql`${experience.version} + 1` })
    .where(and(eq(experience.id, id), eq(experience.version, version)))
    .returning({ id: experience.id });
  if (!row) return missOrConflict(db, id);
  return mustRead(db, id);
}

/** Move to drafts (EXP-005, OD-103): off the site, content kept. */
export async function writeUnpublished(
  db: Db,
  id: string,
  version: number,
): Promise<AdminExperience> {
  const [row] = await db
    .update(experience)
    .set({ status: "draft", version: sql`${experience.version} + 1` })
    .where(and(eq(experience.id, id), eq(experience.version, version)))
    .returning({ id: experience.id });
  if (!row) return missOrConflict(db, id);
  return mustRead(db, id);
}

/** Duplicate (EXP-005, OD-102): a draft copy of the editing values (media keys shared), new slug, placed below. */
export async function insertDuplicate(db: Db, id: string): Promise<AdminExperience> {
  const copyId = await db.transaction(async (tx) => {
    await bumpOrderVersion(tx);
    const [source] = await tx.select().from(experience).where(eq(experience.id, id));
    if (!source) throw new ExperienceNotFoundError();
    const editing = editingOf(source);
    const slug = slugFromCompany(editing.company || editing.slug, await takenSlugs(tx));
    await tx
      .update(experience)
      .set({ position: sql`${experience.position} + 1`, updatedAt: sql`${experience.updatedAt}` })
      .where(sql`${experience.position} > ${source.position}`);
    const row = await insertRow(tx, {
      ...snapshotToColumns({ ...editing, slug }),
      status: "draft",
      position: source.position + 1,
      draft: null,
      version: 1,
    });
    return row.id;
  });
  return mustRead(db, copyId);
}

/** Every upload key a snapshot stores: logo, gallery, share image and rich text images, with their variants. */
export function snapshotKeys(
  snapshot: Pick<
    ExperienceSnapshotRow,
    "logoKey" | "logoVariants" | "gallery" | "ogImageKey" | "details"
  >,
): Set<string> {
  const keys = new Set<string>();
  if (snapshot.logoKey) keys.add(snapshot.logoKey);
  for (const variant of snapshot.logoVariants ?? []) keys.add(variant.key);
  for (const item of snapshot.gallery ?? []) {
    keys.add(item.key);
    for (const variant of item.variants ?? []) keys.add(variant.key);
  }
  if (snapshot.ogImageKey) keys.add(snapshot.ogImageKey);
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    const record = node as { type?: unknown; attrs?: { src?: unknown }; content?: unknown };
    if (record.type === "image" && typeof record.attrs?.src === "string")
      keys.add(record.attrs.src);
    if (Array.isArray(record.content)) for (const child of record.content) walk(child);
  };
  walk(snapshot.details);
  return keys;
}

/** Every upload key one role stores now (published columns and draft); empty when the role does not exist. */
export async function readExperienceKeys(db: Db, id: string): Promise<Set<string>> {
  const [row] = await db
    .select({
      logoKey: experience.logoKey,
      logoVariants: experience.logoVariants,
      gallery: experience.gallery,
      ogImageKey: experience.ogImageKey,
      details: experience.details,
      draft: experience.draft,
    })
    .from(experience)
    .where(eq(experience.id, id));
  if (!row) return new Set();
  const keys = snapshotKeys(row);
  if (row.draft) for (const k of snapshotKeys(row.draft)) keys.add(k);
  return keys;
}

/** Deletes a role (EXP-005), version checked; redirects cascade. Returns the keys the row stored. */
export async function removeExperience(db: Db, id: string, version: number): Promise<Set<string>> {
  return db.transaction(async (tx) => {
    await bumpOrderVersion(tx);
    const [row] = await tx
      .delete(experience)
      .where(and(eq(experience.id, id), eq(experience.version, version)))
      .returning();
    if (!row) return missOrConflict(tx, id);
    const keys = snapshotKeys(rowToSnapshot(row));
    if (row.draft) for (const k of snapshotKeys(row.draft)) keys.add(k);
    return keys;
  });
}

/**
 * Rewrites the order (EXP-008): `ids` must be every role exactly once and `version` the current order version;
 * otherwise a conflict, and nothing changes. Returns the new order version.
 */
export async function writeOrder(db: Db, ids: string[], version: number): Promise<number> {
  return db.transaction(async (tx) => {
    const [bumped] =
      version === 0
        ? await tx
            .insert(experienceOrder)
            .values({ id: 1, version: 1 })
            .onConflictDoNothing()
            .returning({ version: experienceOrder.version })
        : await tx
            .update(experienceOrder)
            .set({ version: sql`${experienceOrder.version} + 1` })
            .where(and(eq(experienceOrder.id, 1), eq(experienceOrder.version, version)))
            .returning({ version: experienceOrder.version });
    if (!bumped) throw new VersionConflictError("The order changed; reload and try again");
    const rows = await tx.select({ id: experience.id }).from(experience);
    const current = new Set(rows.map((r) => r.id));
    if (
      ids.length !== current.size ||
      new Set(ids).size !== ids.length ||
      !ids.every((x) => current.has(x))
    ) {
      throw new VersionConflictError("The roles changed; reload and try again");
    }
    for (const [position, id] of ids.entries()) {
      // Position-only writes keep `updated_at` (the last save): `$onUpdate` would stamp every row.
      await tx
        .update(experience)
        .set({ position, updatedAt: sql`${experience.updatedAt}` })
        .where(eq(experience.id, id));
    }
    return bumped.version;
  });
}

/** True when any role stores `key` (published columns or draft). Registered with the storage reference registry. */
export async function experienceReferencesUploadKey(db: Db, key: string): Promise<boolean> {
  const rows = await db
    .select({
      logoKey: experience.logoKey,
      logoVariants: experience.logoVariants,
      gallery: experience.gallery,
      ogImageKey: experience.ogImageKey,
      details: experience.details,
      draft: experience.draft,
    })
    .from(experience);
  for (const row of rows) {
    if (snapshotKeys(row).has(key)) return true;
    if (row.draft && snapshotKeys(row.draft).has(key)) return true;
  }
  return false;
}

/**
 * True when any feature stores `key` (a role, the profile, the site share image), when a lookup fails or when a
 * source is missing (EXP-005). Media deletion never removes such a key.
 */
export async function isExperienceUploadKeyReferenced(db: Db, key: string): Promise<boolean> {
  return isUploadKeyReferencedAnywhere(db, key);
}
