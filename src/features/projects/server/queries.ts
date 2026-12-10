import { and, asc, eq, ne, sql } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import {
  project,
  projectOrder,
  projectSlugRedirect,
  siteSettings,
  type MediaVariant,
  type ProjectSnapshotRow,
} from "@/server/db/schema";
import { VersionConflictError } from "@/server/errors";
import { mediaUrl, safeMediaBase } from "@/shared/lib/rich-text/media";
import { toPlainText } from "@/shared/lib/rich-text/plain-text";
import { RICH_TEXT_MAX_CHARS } from "@/shared/lib/rich-text/schema";
import {
  PROJECT_LIMITS,
  type AdminProject,
  type AdminProjectList,
  type ProjectCreateInput,
  type ProjectEditable,
  type PublicMediaVariant,
  type PublicProject,
} from "../schemas/project";
import { ProjectNotFoundError, ProjectSlugTakenError } from "./errors";
import { projectSnapshotKeys } from "./key-references";
import { isUndefinedTable, isUniqueViolation } from "./pg-errors";
import { slugFromName } from "./slug";

type Row = typeof project.$inferSelect;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Executor = Db | Tx;

/** The committed columns of a row as an editable snapshot. */
function rowToSnapshot(row: Row): ProjectSnapshotRow {
  return {
    slug: row.slug,
    name: row.name,
    role: row.role,
    category: row.category,
    year: row.year,
    liveUrl: row.liveUrl,
    repoUrl: row.repoUrl,
    featured: row.featured,
    coverKey: row.coverKey,
    coverVariants: row.coverVariants ?? [],
    coverPattern: row.coverPattern ?? null,
    summary: row.summary,
    impact: row.impact,
    details: row.details,
    stack: row.stack ?? [],
    gallery: row.gallery ?? [],
    metaTitle: row.metaTitle,
    metaDescription: row.metaDescription,
    ogImageKey: row.ogImageKey,
    showOnHomepage: row.showOnHomepage,
    showCaseStudy: row.showCaseStudy,
  };
}

/** Committed columns from an editable payload; `detailsText` is derived (RTE-022). */
function snapshotToColumns(input: ProjectEditable | ProjectSnapshotRow) {
  return {
    slug: input.slug,
    name: input.name,
    role: input.role,
    category: input.category,
    year: input.year,
    liveUrl: input.liveUrl,
    repoUrl: input.repoUrl,
    featured: input.featured,
    coverKey: input.coverKey,
    coverVariants: input.coverVariants,
    coverPattern: input.coverPattern ?? null,
    summary: input.summary,
    impact: input.impact,
    details: input.details,
    detailsText: toPlainText(input.details, RICH_TEXT_MAX_CHARS),
    stack: input.stack,
    gallery: input.gallery,
    metaTitle: input.metaTitle,
    metaDescription: input.metaDescription,
    ogImageKey: input.ogImageKey,
    showOnHomepage: input.showOnHomepage,
    showCaseStudy: input.showCaseStudy,
  };
}

export function editingOf(row: Row): ProjectSnapshotRow {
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

function publicVariants(base: string | null, variants: MediaVariant[]): PublicMediaVariant[] {
  return variants.flatMap((variant) => {
    const url = mediaUrl(base, variant.key);
    return url ? [{ url, width: variant.width, height: variant.height }] : [];
  });
}

/**
 * Published columns with resolved media URLs (PRJ-002). No draft value is read; media appear only as public URLs,
 * never as bare key fields.
 */
function toPublicProject(row: Row & { year: number }, base: string | null): PublicProject {
  const coverUrl = row.coverKey ? mediaUrl(base, row.coverKey) : null;
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    role: row.role,
    category: row.category,
    year: row.year,
    liveUrl: row.liveUrl,
    repoUrl: row.repoUrl,
    featured: row.featured,
    cover: coverUrl
      ? { url: coverUrl, variants: publicVariants(base, row.coverVariants ?? []) }
      : null,
    coverPattern: row.coverPattern ?? null,
    summary: row.summary,
    impact: row.impact,
    details: row.details,
    detailsText: row.detailsText,
    stack: row.stack ?? [],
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
    showCaseStudy: row.showCaseStudy,
    mediaBaseUrl: safeMediaBase(base),
    publishedAt: (row.publishedAt ?? row.updatedAt).toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

const hasYear = (row: Row): row is Row & { year: number } => row.year !== null;

const listOrder = [asc(project.position), asc(project.createdAt)] as const;

/** Published projects in `position` order (PRJ-002); an empty list when the table is missing. */
export async function readPublishedProjects(db: Db): Promise<PublicProject[]> {
  try {
    const [rows, meta] = await Promise.all([
      db
        .select()
        .from(project)
        .where(eq(project.status, "published"))
        .orderBy(...listOrder),
      readStorageMeta(db),
    ]);
    return rows.filter(hasYear).map((row) => toPublicProject(row, meta.publicBaseUrl));
  } catch (error) {
    if (isUndefinedTable(error)) return [];
    throw error;
  }
}

/**
 * One published project by its current slug, `{ redirectTo }` for an old slug of a published project (PRJ-008), or
 * null (unknown, unpublished, or the table is missing). A live slug always wins over a redirect.
 */
export async function readPublishedProjectBySlug(
  db: Db,
  slug: string,
): Promise<PublicProject | { redirectTo: string } | null> {
  try {
    const [row] = await db
      .select()
      .from(project)
      .where(and(eq(project.slug, slug), eq(project.status, "published")));
    if (row && hasYear(row)) {
      const meta = await readStorageMeta(db);
      return toPublicProject(row, meta.publicBaseUrl);
    }
    if (row) return null;
    const [redirect] = await db
      .select({ slug: project.slug })
      .from(projectSlugRedirect)
      .innerJoin(project, eq(project.id, projectSlugRedirect.projectId))
      .where(and(eq(projectSlugRedirect.oldSlug, slug), eq(project.status, "published")));
    return redirect && redirect.slug !== slug ? { redirectTo: redirect.slug } : null;
  } catch (error) {
    if (isUndefinedTable(error)) return null;
    throw error;
  }
}

async function readOrderVersion(db: Executor): Promise<number> {
  const [row] = await db.select({ version: projectOrder.version }).from(projectOrder);
  return row?.version ?? 0;
}

/** Uncached admin list (PRJ-030): every project in order, editing values from the draft when there is one. */
export async function readAdminProjectList(db: Db): Promise<AdminProjectList> {
  const [rows, orderVersion, meta] = await Promise.all([
    db
      .select()
      .from(project)
      .orderBy(...listOrder),
    readOrderVersion(db),
    readStorageMeta(db),
  ]);
  return {
    items: rows.map((row) => ({
      id: row.id,
      slug: row.slug,
      status: row.status,
      position: row.position,
      editing: editingOf(row),
      published: {
        slug: row.slug,
        featured: row.featured,
        showOnHomepage: row.showOnHomepage,
        showCaseStudy: row.showCaseStudy,
      },
      hasDraft: row.draft !== null,
      version: row.version,
      publishedAt: row.publishedAt,
      draftUpdatedAt: row.draftUpdatedAt,
      updatedAt: row.updatedAt,
    })),
    orderVersion,
    storagePublicBaseUrl: meta.publicBaseUrl,
    storageConfigured: meta.configured,
  };
}

/** Uncached admin state of one project, or null when the id is unknown. */
export async function readAdminProject(db: Executor, id: string): Promise<AdminProject | null> {
  const [[row], meta] = await Promise.all([
    db.select().from(project).where(eq(project.id, id)),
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

async function mustRead(db: Executor, id: string): Promise<AdminProject> {
  const state = await readAdminProject(db, id);
  if (!state) throw new ProjectNotFoundError();
  return state;
}

/**
 * Bumps the order version (creating the row on first use) and locks it, so structural changes (create, duplicate,
 * delete) and reorders run one at a time and a reorder based on an older list is refused (PRJ-009).
 */
async function bumpOrderVersion(tx: Tx): Promise<number> {
  const [row] = await tx
    .insert(projectOrder)
    .values({ id: 1, version: 1 })
    .onConflictDoUpdate({
      target: projectOrder.id,
      set: { version: sql`${projectOrder.version} + 1` },
    })
    .returning({ version: projectOrder.version });
  return row!.version;
}

/** Every slug in use (PRJ-008): live slugs, slugs in drafts and old (redirecting) slugs. */
async function takenSlugs(tx: Executor): Promise<Set<string>> {
  const [rows, redirects] = await Promise.all([
    tx.select({ slug: project.slug, draft: project.draft }).from(project),
    tx.select({ slug: projectSlugRedirect.oldSlug }).from(projectSlugRedirect),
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
    .select({ id: project.id })
    .from(project)
    .where(id ? and(eq(project.slug, slug), ne(project.id, id)) : eq(project.slug, slug));
  return rows.length > 0;
}

async function insertRow(tx: Tx, values: typeof project.$inferInsert): Promise<Row> {
  try {
    const [row] = await tx.insert(project).values(values).returning();
    return row!;
  } catch (error) {
    if (isUniqueViolation(error)) throw new ProjectSlugTakenError(values.slug);
    throw error;
  }
}

async function nextPosition(tx: Tx): Promise<number> {
  const [row] = await tx
    .select({ max: sql<number | null>`max(${project.position})` })
    .from(project);
  const max = row?.max;
  return max === null || max === undefined ? 0 : Number(max) + 1;
}

/**
 * Creates a project as a draft at the end of the order (PRJ-003) with a unique slug: the given one (refused when a
 * live slug of another project), or generated from the name avoiding live, draft and old slugs (PRJ-008).
 */
export async function insertProject(db: Db, input: ProjectCreateInput): Promise<AdminProject> {
  const id = await db.transaction(async (tx) => {
    await bumpOrderVersion(tx);
    let slug = input.slug;
    if (slug) {
      if (await liveSlugUsedByOther(tx, slug, null)) throw new ProjectSlugTakenError(slug);
    } else {
      slug = slugFromName(input.name, await takenSlugs(tx));
    }
    const row = await insertRow(tx, {
      ...snapshotToColumns({ ...input, slug }),
      status: "draft",
      position: await nextPosition(tx),
      draft: null,
      version: 1,
    });
    return row.id;
  });
  return mustRead(db, id);
}

/** Throws not-found for an unknown id, else a version conflict (nothing was written). */
async function missOrConflict(db: Executor, id: string): Promise<never> {
  const [row] = await db.select({ id: project.id }).from(project).where(eq(project.id, id));
  if (!row) throw new ProjectNotFoundError();
  throw new VersionConflictError();
}

/**
 * The slug column a draft save leaves: a never-published project's column follows its draft slug when no other
 * project uses that slug live, so a renamed draft never keeps reserving its first slug (PRJ-008); a project that was
 * ever published keeps its live slug until the next publish.
 */
const followDraftSlug = (id: string, slug: string) =>
  sql`case when ${project.publishedAt} is null and not exists (select 1 from project as other where other.slug = ${slug} and other.id <> ${id}) then ${slug} else ${project.slug} end`;

/** Saves the draft only (PRJ-003): published columns stay as they are (a never-published slug follows the draft). */
export async function writeProjectDraft(
  db: Db,
  id: string,
  input: ProjectEditable,
  version: number,
): Promise<AdminProject> {
  const write = (followSlug: boolean) =>
    db
      .update(project)
      .set({
        draft: input,
        draftUpdatedAt: new Date(),
        version: sql`${project.version} + 1`,
        ...(followSlug ? { slug: followDraftSlug(id, input.slug) } : {}),
      })
      .where(and(eq(project.id, id), eq(project.version, version)))
      .returning({ id: project.id });
  let rows: { id: string }[];
  try {
    rows = await write(true);
  } catch (error) {
    // Another project took the slug at the same moment: save the draft and keep the column.
    if (!isUniqueViolation(error)) throw error;
    rows = await write(false);
  }
  if (!rows[0]) return missOrConflict(db, id);
  return mustRead(db, id);
}

/**
 * Publishes (PRJ-004): copies the payload to the columns, clears the draft, sets `published` and `publishedAt`. A
 * changed slug of a project that was ever published keeps the old slug as a redirect; a live slug always wins, so a
 * redirect with the new slug's name is deleted (PRJ-008).
 */
export async function writePublishedProject(
  db: Db,
  id: string,
  input: ProjectEditable,
  version: number,
): Promise<AdminProject> {
  await db.transaction(async (tx) => {
    const [row] = await tx.select().from(project).where(eq(project.id, id)).for("update");
    if (!row) throw new ProjectNotFoundError();
    if (row.version !== version) throw new VersionConflictError();
    if (input.slug !== row.slug) {
      if (await liveSlugUsedByOther(tx, input.slug, id))
        throw new ProjectSlugTakenError(input.slug);
      if (row.publishedAt) {
        await tx
          .insert(projectSlugRedirect)
          .values({ oldSlug: row.slug, projectId: id })
          .onConflictDoUpdate({ target: projectSlugRedirect.oldSlug, set: { projectId: id } });
      }
    }
    // The slug is live now; a redirect with that name (this project's or another's) would never be reached.
    await tx.delete(projectSlugRedirect).where(eq(projectSlugRedirect.oldSlug, input.slug));
    try {
      await tx
        .update(project)
        .set({
          ...snapshotToColumns(input),
          status: "published",
          draft: null,
          draftUpdatedAt: null,
          publishedAt: new Date(),
          version: sql`${project.version} + 1`,
        })
        .where(eq(project.id, id));
    } catch (error) {
      if (isUniqueViolation(error)) throw new ProjectSlugTakenError(input.slug);
      throw error;
    }
  });
  return mustRead(db, id);
}

/** Discards the draft (PRJ-005); the committed columns stay. */
export async function clearProjectDraft(
  db: Db,
  id: string,
  version: number,
): Promise<AdminProject> {
  const [row] = await db
    .update(project)
    .set({ draft: null, draftUpdatedAt: null, version: sql`${project.version} + 1` })
    .where(and(eq(project.id, id), eq(project.version, version)))
    .returning({ id: project.id });
  if (!row) return missOrConflict(db, id);
  return mustRead(db, id);
}

/** Move to drafts (PRJ-005): off the site, content kept. */
export async function writeUnpublished(db: Db, id: string, version: number): Promise<AdminProject> {
  const [row] = await db
    .update(project)
    .set({ status: "draft", version: sql`${project.version} + 1` })
    .where(and(eq(project.id, id), eq(project.version, version)))
    .returning({ id: project.id });
  if (!row) return missOrConflict(db, id);
  return mustRead(db, id);
}

const COPY_SUFFIX = " (copy)";

/** `Skyvoya` gives `Skyvoya (copy)`, cut so the result fits the name limit (PRJ-005). */
export function copyName(name: string): string {
  const room = PROJECT_LIMITS.name - COPY_SUFFIX.length;
  return `${name.slice(0, room).trimEnd()}${COPY_SUFFIX}`;
}

/**
 * Duplicate (PRJ-005): a draft copy of the editing values (media keys shared) placed right below the original, with
 * " (copy)" appended to the name and a new unique slug from the original name.
 */
export async function insertDuplicate(db: Db, id: string): Promise<AdminProject> {
  const copyId = await db.transaction(async (tx) => {
    await bumpOrderVersion(tx);
    const [source] = await tx.select().from(project).where(eq(project.id, id));
    if (!source) throw new ProjectNotFoundError();
    const editing = editingOf(source);
    const slug = slugFromName(editing.name || editing.slug, await takenSlugs(tx));
    await tx
      .update(project)
      .set({ position: sql`${project.position} + 1`, updatedAt: sql`${project.updatedAt}` })
      .where(sql`${project.position} > ${source.position}`);
    const row = await insertRow(tx, {
      ...snapshotToColumns({ ...editing, slug, name: copyName(editing.name) }),
      status: "draft",
      position: source.position + 1,
      draft: null,
      version: 1,
    });
    return row.id;
  });
  return mustRead(db, copyId);
}

/** Deletes a project (PRJ-005), version checked; redirects cascade. Returns the keys the row stored. */
export async function removeProject(db: Db, id: string, version: number): Promise<Set<string>> {
  return db.transaction(async (tx) => {
    await bumpOrderVersion(tx);
    const [row] = await tx
      .delete(project)
      .where(and(eq(project.id, id), eq(project.version, version)))
      .returning();
    if (!row) return missOrConflict(tx, id);
    const keys = projectSnapshotKeys(rowToSnapshot(row));
    if (row.draft) for (const key of projectSnapshotKeys(row.draft)) keys.add(key);
    return keys;
  });
}

/**
 * Rewrites the order (PRJ-009): `ids` must be every project exactly once and `version` the current order version;
 * otherwise a conflict, and nothing changes. Returns the new order version.
 */
export async function writeOrder(db: Db, ids: string[], version: number): Promise<number> {
  return db.transaction(async (tx) => {
    const [bumped] =
      version === 0
        ? await tx
            .insert(projectOrder)
            .values({ id: 1, version: 1 })
            .onConflictDoNothing()
            .returning({ version: projectOrder.version })
        : await tx
            .update(projectOrder)
            .set({ version: sql`${projectOrder.version} + 1` })
            .where(and(eq(projectOrder.id, 1), eq(projectOrder.version, version)))
            .returning({ version: projectOrder.version });
    if (!bumped) throw new VersionConflictError("The order changed; reload and try again");
    const rows = await tx.select({ id: project.id }).from(project);
    const current = new Set(rows.map((r) => r.id));
    if (
      ids.length !== current.size ||
      new Set(ids).size !== ids.length ||
      !ids.every((x) => current.has(x))
    ) {
      throw new VersionConflictError("The projects changed; reload and try again");
    }
    for (const [position, id] of ids.entries()) {
      // Position-only writes keep `updated_at` (the last save): `$onUpdate` would stamp every row.
      await tx
        .update(project)
        .set({ position, updatedAt: sql`${project.updatedAt}` })
        .where(eq(project.id, id));
    }
    return bumped.version;
  });
}

/**
 * Stack items of the other projects (PRJ-007), most used first (ties alphabetical), one entry per item regardless of
 * case (the first spelling seen wins). Reads the editing values (draft or committed) of every project but `excludeId`.
 */
export async function readStackSuggestions(db: Db, excludeId?: string): Promise<string[]> {
  const rows = await db
    .select({ id: project.id, stack: project.stack, draft: project.draft })
    .from(project)
    .orderBy(...listOrder);
  const counts = new Map<string, { label: string; count: number }>();
  for (const row of rows) {
    if (row.id === excludeId) continue;
    const stack = row.draft?.stack ?? row.stack ?? [];
    for (const item of new Set(stack.map((s) => s.trim()).filter(Boolean))) {
      const folded = item.toLowerCase();
      const entry = counts.get(folded);
      if (entry) entry.count += 1;
      else counts.set(folded, { label: item, count: 1 });
    }
  }
  return [...counts.values()]
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .map((entry) => entry.label);
}
