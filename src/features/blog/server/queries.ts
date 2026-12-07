import { and, eq, inArray, lte, ne, sql } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import {
  blogPost,
  blogPostSlugRedirect,
  siteSettings,
  type BlogPostDraftRow,
  type BlogPostSnapshotRow,
  type MediaVariant,
} from "@/server/db/schema";
import { EMPTY_RICH_TEXT } from "@/shared/lib/rich-text/normalize";
import { mediaUrl, safeMediaBase } from "@/shared/lib/rich-text/media";
import { toPlainText } from "@/shared/lib/rich-text/plain-text";
import type { RichTextDoc } from "@/shared/lib/rich-text/types";
import { countWords, readingMinutes } from "../lib/format";
import {
  blogCacheLife,
  isPublic,
  publicPosts,
  scheduleIssue,
  type BlogCacheLife,
} from "../lib/visibility";
import {
  BLOG_LIMITS,
  blockingIssues,
  tagKey,
  type AdminPost,
  type AdminPostCounts,
  type AdminPostList,
  type AdminPostListItem,
  type AdminTab,
  type PostDraftInput,
  type PublicMediaVariant,
  type PublicPostDetail,
  type PublicPostEntry,
} from "../schemas/post";
import {
  alreadyPublished,
  BlogWriteError,
  notFound,
  slugTaken,
  validationFailed,
  versionConflict,
} from "./errors";
import { postRowKeys } from "./key-references";
import { isPinViolation, isSlugViolation, isUndefinedTable } from "./pg-errors";
import { generateSlug, UNTITLED_SLUG } from "./slug";

type Row = typeof blogPost.$inferSelect;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Executor = Db | Tx;

/** Room for the block separators `toPlainText` adds on top of the 50,000 characters of text. */
const BODY_TEXT_MAX = BLOG_LIMITS.bodyChars * 2;

/** Plain text of a body (RTE-022) and its words (BLG-011). */
export function bodyStats(body: RichTextDoc): { bodyText: string; wordCount: number } {
  const bodyText = toPlainText(body, BODY_TEXT_MAX);
  return { bodyText, wordCount: countWords(bodyText) };
}

const iso = (date: Date | null) => (date ? date.toISOString() : null);

/**
 * The committed columns of a row as an editable snapshot. The Publish date field shows the scheduled time of a
 * scheduled post and the shown date of a published one (so a republish keeps it, BLG-005); a draft has none.
 */
function rowToSnapshot(row: Row): BlogPostSnapshotRow {
  return {
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt,
    body: row.body,
    coverKey: row.coverKey,
    coverVariants: row.coverVariants ?? [],
    coverAlt: row.coverAlt,
    tags: row.tags ?? [],
    pinned: row.pinned,
    showOnHomepage: row.showOnHomepage,
    metaTitle: row.metaTitle,
    metaDescription: row.metaDescription,
    ogImageKey: row.ogImageKey,
    publishDate:
      row.status === "scheduled"
        ? iso(row.scheduledAt)
        : row.status === "published"
          ? iso(row.publishedAt)
          : null,
  };
}

/** A stored draft without its computed word count. */
function draftSnapshot(draft: BlogPostDraftRow): BlogPostSnapshotRow {
  const snapshot: Partial<BlogPostDraftRow> = { ...draft };
  delete snapshot.wordCount;
  return snapshot as BlogPostSnapshotRow;
}

export function editingOf(row: Row): BlogPostSnapshotRow {
  return row.draft ? draftSnapshot(row.draft) : rowToSnapshot(row);
}

const editingWords = (row: Pick<Row, "draft" | "wordCount">) =>
  row.draft?.wordCount ?? row.wordCount;

/** Committed columns from a snapshot; `bodyText` and `wordCount` are derived (RTE-022, BLG-011). */
function snapshotToColumns(input: BlogPostSnapshotRow) {
  return {
    slug: input.slug,
    title: input.title,
    excerpt: input.excerpt,
    body: input.body,
    ...bodyStats(input.body),
    coverKey: input.coverKey,
    coverVariants: input.coverVariants,
    coverAlt: input.coverAlt,
    tags: input.tags,
    pinned: input.pinned,
    showOnHomepage: input.showOnHomepage,
    metaTitle: input.metaTitle,
    metaDescription: input.metaDescription,
    ogImageKey: input.ogImageKey,
  };
}

/** True once the post has been public (its live slug then never changes by itself, BLG-010). */
const everPublic = (row: Pick<Row, "status" | "firstPublishedAt">) =>
  row.status === "published" || row.firstPublishedAt !== null;

export async function readStorageMeta(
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

/** Published columns as a public list entry (BLG-002): never a draft value; media only as public URLs. */
function toPublicEntry(row: Row, base: string | null): PublicPostEntry {
  const coverUrl = row.coverKey ? mediaUrl(base, row.coverKey) : null;
  return {
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt,
    publishedAt: (row.publishedAt ?? row.scheduledAt ?? row.updatedAt).toISOString(),
    readingMinutes: readingMinutes(row.wordCount),
    tags: row.tags ?? [],
    cover: coverUrl
      ? { url: coverUrl, variants: publicVariants(base, row.coverVariants ?? []) }
      : null,
    pinned: row.pinned,
    showOnHomepage: row.showOnHomepage,
    updatedAt: row.updatedAt.toISOString(),
    wordCount: row.wordCount,
  };
}

function toPublicDetail(row: Row, base: string | null): PublicPostDetail {
  return {
    ...toPublicEntry(row, base),
    body: row.body,
    coverAlt: row.coverAlt,
    metaTitle: row.metaTitle,
    metaDescription: row.metaDescription,
    ogImage: row.ogImageKey ? mediaUrl(base, row.ogImageKey) : null,
    mediaBaseUrl: safeMediaBase(base),
  };
}

/** Rows that can be public now or later (published, scheduled). */
const maybePublic = inArray(blogPost.status, ["published", "scheduled"]);

/**
 * The public posts at `now` in site order (BLG-002, BLG-008) and the `cacheLife` the cached read uses (the next due
 * scheduled time). An empty list when the table is missing.
 */
export async function readPublicPosts(
  db: Db,
  now: Date,
): Promise<{ posts: PublicPostEntry[]; life: BlogCacheLife }> {
  try {
    const [rows, meta] = await Promise.all([
      db.select().from(blogPost).where(maybePublic),
      readStorageMeta(db),
    ]);
    return {
      posts: publicPosts(rows, now).map((row) => toPublicEntry(row, meta.publicBaseUrl)),
      life: blogCacheLife(rows, now),
    };
  } catch (error) {
    if (isUndefinedTable(error)) return { posts: [], life: "max" };
    throw error;
  }
}

export type PostSlugResolution =
  | { status: "live"; post: PublicPostDetail }
  | { status: "redirect"; slug: string }
  | { status: "missing" };

/**
 * A slug at `now` (BLG-010): the public post using it (`live`), the current slug of the public post that used it
 * before (`redirect`), or `missing` (unknown, draft, scheduled ahead, or the table is missing). A live slug always
 * wins over a redirect. Also answers the `cacheLife` (the next due scheduled time).
 */
export async function readPostSlug(
  db: Db,
  slug: string,
  now: Date,
): Promise<{ resolution: PostSlugResolution; life: BlogCacheLife }> {
  try {
    const scheduled = await db
      .select({ status: blogPost.status, scheduledAt: blogPost.scheduledAt })
      .from(blogPost)
      .where(eq(blogPost.status, "scheduled"));
    const life = blogCacheLife(scheduled, now);
    const [row] = await db
      .select()
      .from(blogPost)
      .where(and(eq(blogPost.slug, slug), maybePublic));
    if (row && isPublic(row, now)) {
      const meta = await readStorageMeta(db);
      return {
        resolution: { status: "live", post: toPublicDetail(row, meta.publicBaseUrl) },
        life,
      };
    }
    const [target] = await db
      .select({ slug: blogPost.slug, status: blogPost.status, scheduledAt: blogPost.scheduledAt })
      .from(blogPostSlugRedirect)
      .innerJoin(blogPost, eq(blogPost.id, blogPostSlugRedirect.postId))
      .where(eq(blogPostSlugRedirect.oldSlug, slug));
    if (target && target.slug !== slug && isPublic(target, now)) {
      return { resolution: { status: "redirect", slug: target.slug }, life };
    }
    return { resolution: { status: "missing" }, life };
  } catch (error) {
    if (isUndefinedTable(error)) return { resolution: { status: "missing" }, life: "max" };
    throw error;
  }
}

/**
 * Turns scheduled posts whose time has come into `published` (BLG-006), so the admin tabs and counts agree with the
 * site. Idempotent. The content and the public result do not change (the visibility rule already shows them), so
 * neither `version` nor `updatedAt` moves and nothing is revalidated. Returns the ids promoted.
 */
export async function promoteDue(db: Executor, now: Date): Promise<string[]> {
  const rows = await db
    .update(blogPost)
    .set({
      status: "published",
      firstPublishedAt: sql`coalesce(${blogPost.firstPublishedAt}, ${blogPost.scheduledAt})`,
      scheduledAt: null,
      updatedAt: sql`${blogPost.updatedAt}`,
    })
    .where(and(eq(blogPost.status, "scheduled"), lte(blogPost.scheduledAt, now)))
    .returning({ id: blogPost.id });
  return rows.map((row) => row.id);
}

const listColumns = {
  id: blogPost.id,
  slug: blogPost.slug,
  status: blogPost.status,
  title: blogPost.title,
  excerpt: blogPost.excerpt,
  tags: blogPost.tags,
  pinned: blogPost.pinned,
  wordCount: blogPost.wordCount,
  publishedAt: blogPost.publishedAt,
  scheduledAt: blogPost.scheduledAt,
  firstPublishedAt: blogPost.firstPublishedAt,
  draftUpdatedAt: blogPost.draftUpdatedAt,
  updatedAt: blogPost.updatedAt,
  version: blogPost.version,
  // The draft without its body: the list never needs it.
  draft: sql<Omit<BlogPostDraftRow, "body"> | null>`${blogPost.draft} - 'body'`,
};

type ListRow = {
  [K in keyof typeof listColumns]: K extends "draft"
    ? Omit<BlogPostDraftRow, "body"> | null
    : Row[K & keyof Row];
};

function toListItem(row: ListRow): AdminPostListItem {
  const editing = row.draft ?? row;
  const wordCount = row.draft?.wordCount ?? row.wordCount;
  return {
    id: row.id,
    slug: row.slug,
    status: row.status,
    title: editing.title,
    excerpt: editing.excerpt,
    tags: editing.tags ?? [],
    pinned: row.pinned,
    wordCount,
    readingMinutes: readingMinutes(wordCount),
    publishedAt: row.publishedAt,
    scheduledAt: row.scheduledAt,
    draftUpdatedAt: row.draftUpdatedAt,
    updatedAt: row.updatedAt,
    hasDraft: row.draft !== null,
    everPublished: everPublic(row),
    version: row.version,
  };
}

/** The admin list order (BLG-031, OD-197): pinned, scheduled (soonest first), published (newest), drafts (last edited). */
function adminRank(item: AdminPostListItem): number {
  if (item.status === "published" && item.pinned) return 0;
  if (item.status === "scheduled") return 1;
  if (item.status === "published") return 2;
  return 3;
}

export function adminOrder(a: AdminPostListItem, b: AdminPostListItem): number {
  const rank = adminRank(a) - adminRank(b);
  if (rank !== 0) return rank;
  const t = (date: Date | null) => date?.getTime() ?? 0;
  let diff = 0;
  if (a.status === "scheduled") diff = t(a.scheduledAt) - t(b.scheduledAt);
  else if (a.status === "published") diff = t(b.publishedAt) - t(a.publishedAt);
  else diff = t(b.draftUpdatedAt ?? b.updatedAt) - t(a.draftUpdatedAt ?? a.updatedAt);
  return diff || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

const inTab = (tab: AdminTab, item: AdminPostListItem) =>
  tab === "all" ||
  (tab === "published" && item.status === "published") ||
  (tab === "scheduled" && item.status === "scheduled") ||
  (tab === "drafts" && item.status === "draft");

/** Rows per admin page (BLG-032). */
export const ADMIN_PAGE_SIZE = 20;

/**
 * Every post as an admin list item, in the admin order, without bodies and without promoting due posts (the counts,
 * the summary and the Overview classify them through the visibility rule, BLG-008). An empty list when the table is
 * missing.
 */
export async function readPostItems(db: Db): Promise<AdminPostListItem[]> {
  try {
    const rows = (await db.select(listColumns).from(blogPost)) as ListRow[];
    return rows.map(toListItem).sort(adminOrder);
  } catch (error) {
    if (isUndefinedTable(error)) return [];
    throw error;
  }
}

/** What the SEO rule needs of a public post (BLG-079): its id for the editor link and its published titles. */
export type PublicPostHead = { id: string; title: string; metaTitle: string };

/** The public posts at `now` in site order (BLG-008), as SEO heads. An empty list when the table is missing. */
export async function readPublicHeads(db: Db, now: Date): Promise<PublicPostHead[]> {
  try {
    const rows = await db
      .select({
        id: blogPost.id,
        title: blogPost.title,
        metaTitle: blogPost.metaTitle,
        status: blogPost.status,
        scheduledAt: blogPost.scheduledAt,
        pinned: blogPost.pinned,
        publishedAt: blogPost.publishedAt,
      })
      .from(blogPost)
      .where(maybePublic);
    return publicPosts(rows, now).map(({ id, title, metaTitle }) => ({ id, title, metaTitle }));
  } catch (error) {
    if (isUndefinedTable(error)) return [];
    throw error;
  }
}

/**
 * The admin list (BLG-030..BLG-032): the tab, the search (title, excerpt and tags of the editing values,
 * case-insensitive) and 20 rows after `cursor` (the id of the last row shown, with its offset as a fallback when that
 * row is gone). Tab counts are the totals (the search does not change them). Runs `promoteDue` first (BLG-035).
 */
export async function readAdminPostList(
  db: Db,
  options: { tab?: AdminTab; q?: string; cursor?: string | null },
  now: Date,
): Promise<AdminPostList> {
  await promoteDue(db, now);
  const items = await readPostItems(db);
  const counts: AdminPostCounts = {
    all: items.length,
    published: items.filter((item) => item.status === "published").length,
    scheduled: items.filter((item) => item.status === "scheduled").length,
    drafts: items.filter((item) => item.status === "draft").length,
  };
  const tab = options.tab ?? "all";
  const q = options.q?.trim().toLowerCase() ?? "";
  const matching = items.filter(
    (item) =>
      inTab(tab, item) &&
      (!q ||
        item.title.toLowerCase().includes(q) ||
        item.excerpt.toLowerCase().includes(q) ||
        item.tags.some((tag) => tag.toLowerCase().includes(q))),
  );
  let start = 0;
  const cursor = /^(\d+)\.([0-9a-f-]{36})$/.exec(options.cursor ?? "");
  if (cursor) {
    const index = matching.findIndex((item) => item.id === cursor[2]);
    start = index >= 0 ? index + 1 : Number(cursor[1]);
  }
  const page = matching.slice(start, start + ADMIN_PAGE_SIZE);
  const end = start + page.length;
  const last = page[page.length - 1];
  return {
    items: page,
    counts,
    remaining: Math.max(0, matching.length - end),
    nextCursor: last && end < matching.length ? `${end}.${last.id}` : null,
  };
}

/** Uncached admin state of one post, or null when the id is unknown. */
export async function readAdminPostRow(db: Executor, id: string): Promise<AdminPost | null> {
  const [[row], meta, [pinnedOther]] = await Promise.all([
    db.select().from(blogPost).where(eq(blogPost.id, id)),
    readStorageMeta(db),
    db
      .select({ id: blogPost.id, title: blogPost.title })
      .from(blogPost)
      .where(and(eq(blogPost.pinned, true), ne(blogPost.id, id))),
  ]);
  if (!row) return null;
  return {
    id: row.id,
    status: row.status,
    editing: editingOf(row),
    published: rowToSnapshot(row),
    hasDraft: row.draft !== null,
    wordCount: editingWords(row),
    version: row.version,
    publishedAt: row.publishedAt,
    scheduledAt: row.scheduledAt,
    firstPublishedAt: row.firstPublishedAt,
    draftUpdatedAt: row.draftUpdatedAt,
    updatedAt: row.updatedAt,
    pinnedOther: pinnedOther ?? null,
    storagePublicBaseUrl: meta.publicBaseUrl,
    storageConfigured: meta.configured,
  };
}

/** Serialises every write that reserves or changes a slug, so two writes never take the same one (BLG-010). */
async function lockSlugs(tx: Tx): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('plinth:blog_post_slugs'))`);
}

/**
 * Every slug in use (BLG-010): live slugs, slugs in drafts and old (redirecting) slugs; those of `exceptId` (the
 * post being saved) left out.
 */
async function takenSlugs(tx: Executor, exceptId?: string): Promise<Set<string>> {
  const [rows, redirects] = await Promise.all([
    tx
      .select({
        id: blogPost.id,
        slug: blogPost.slug,
        draftSlug: sql<string | null>`${blogPost.draft} ->> 'slug'`,
      })
      .from(blogPost),
    tx
      .select({ slug: blogPostSlugRedirect.oldSlug, postId: blogPostSlugRedirect.postId })
      .from(blogPostSlugRedirect),
  ]);
  const taken = new Set<string>();
  for (const row of rows) {
    if (row.id === exceptId) continue;
    taken.add(row.slug);
    if (row.draftSlug) taken.add(row.draftSlug);
  }
  for (const redirect of redirects) if (redirect.postId !== exceptId) taken.add(redirect.slug);
  return taken;
}

/**
 * True when another post uses `slug`: as its live slug, in its draft, or as one of its old slugs (BLG-010). This
 * post's own old slugs stay usable (taking one back deletes the redirect on publish).
 */
async function slugUsedByOther(tx: Executor, slug: string, id: string): Promise<boolean> {
  const [rows, redirects] = await Promise.all([
    tx
      .select({ id: blogPost.id })
      .from(blogPost)
      .where(
        and(
          ne(blogPost.id, id),
          sql`(${blogPost.slug} = ${slug} or ${blogPost.draft} ->> 'slug' = ${slug})`,
        ),
      )
      .limit(1),
    tx
      .select({ postId: blogPostSlugRedirect.postId })
      .from(blogPostSlugRedirect)
      .where(and(eq(blogPostSlugRedirect.oldSlug, slug), ne(blogPostSlugRedirect.postId, id))),
  ]);
  return rows.length > 0 || redirects.length > 0;
}

/** Reads and locks one row for a version-checked write; throws the failure otherwise (nothing written). */
async function lockRow(tx: Tx, id: string, version: number): Promise<Row> {
  const [row] = await tx.select().from(blogPost).where(eq(blogPost.id, id)).for("update");
  if (!row) throw new BlogWriteError(notFound);
  if (row.version !== version) throw new BlogWriteError(versionConflict);
  return row;
}

/** Inserts a row; a unique slug clash (a race the lock should prevent) is `slug_taken`. */
async function insertRow(tx: Tx, values: typeof blogPost.$inferInsert): Promise<Row> {
  try {
    const [row] = await tx.insert(blogPost).values(values).returning();
    return row!;
  } catch (error) {
    if (isSlugViolation(error)) throw new BlogWriteError(slugTaken(values.slug));
    throw error;
  }
}

/**
 * Creates an empty draft (BLG-003) with a unique placeholder slug (`untitled`, `untitled-2`, …) and version 1.
 * Returns its id.
 */
export async function insertPost(db: Db): Promise<string> {
  return db.transaction(async (tx) => {
    await lockSlugs(tx);
    const row = await insertRow(tx, {
      slug: generateSlug(UNTITLED_SLUG, await takenSlugs(tx)),
      status: "draft",
      body: structuredClone(EMPTY_RICH_TEXT),
      version: 1,
    });
    return row.id;
  });
}

/**
 * Saves the draft (BLG-004): version checked; writes only `draft` (with its word count) and `draftUpdatedAt`, bumps
 * `version` and keeps `updatedAt`. The draft is always saved, so the autosave never loses text:
 * - a never-published post's slug column follows its draft slug (BLG-010, as PRJ); when another post uses that slug
 *   (live, draft or old), the server gives it the generated `-2`, `-3` suffix in the draft and the column;
 * - a post that was public keeps its live slug until the next publish, and its draft keeps the slug as typed: a taken
 *   one is refused (`slug_taken`) by publish and schedule only.
 */
export async function writeDraft(
  db: Db,
  id: string,
  input: PostDraftInput,
  version: number,
  now: Date,
): Promise<void> {
  await db.transaction(async (tx) => {
    await lockSlugs(tx);
    const row = await lockRow(tx, id, version);
    const follow = row.status === "draft" && !everPublic(row);
    let slug = input.slug;
    if (follow && (await slugUsedByOther(tx, slug, id))) {
      slug = generateSlug(slug, await takenSlugs(tx, id));
    }
    await tx
      .update(blogPost)
      .set({
        draft: { ...input, slug, wordCount: bodyStats(input.body).wordCount },
        draftUpdatedAt: now,
        version: sql`${blogPost.version} + 1`,
        updatedAt: sql`${blogPost.updatedAt}`,
        ...(follow ? { slug } : {}),
      })
      .where(eq(blogPost.id, id));
  });
}

/**
 * Copies the editing values to the published columns for a publish or a schedule (BLG-005, BLG-006): the blocking
 * checks, the slug check, the old slug of a post that was public kept as a redirect (a live slug wins: a redirect
 * with the new slug's name is deleted), and the pin made exclusive in the same transaction (the previously pinned
 * post is unpinned and its version bumped, OD-193).
 */
async function commitEditing(
  tx: Tx,
  row: Row,
  values: { status: "published" | "scheduled"; publishedAt: Date; scheduledAt: Date | null },
  now: Date,
): Promise<void> {
  const editing = editingOf(row);
  const { wordCount } = bodyStats(editing.body);
  const issues = blockingIssues(editing, wordCount);
  if (issues.length > 0) throw new BlogWriteError(validationFailed(issues));
  if (await slugUsedByOther(tx, editing.slug, row.id))
    throw new BlogWriteError(slugTaken(editing.slug));
  if (editing.slug !== row.slug && everPublic(row)) {
    await tx
      .insert(blogPostSlugRedirect)
      .values({ oldSlug: row.slug, postId: row.id })
      .onConflictDoUpdate({ target: blogPostSlugRedirect.oldSlug, set: { postId: row.id } });
  }
  await tx.delete(blogPostSlugRedirect).where(eq(blogPostSlugRedirect.oldSlug, editing.slug));
  if (editing.pinned) {
    await tx
      .update(blogPost)
      .set({ pinned: false, version: sql`${blogPost.version} + 1` })
      .where(and(eq(blogPost.pinned, true), ne(blogPost.id, row.id)));
  }
  const firstPublishedAt =
    values.status === "published" ? (row.firstPublishedAt ?? now) : row.firstPublishedAt;
  try {
    await tx
      .update(blogPost)
      .set({
        ...snapshotToColumns(editing),
        status: values.status,
        draft: null,
        draftUpdatedAt: null,
        publishedAt: values.publishedAt,
        scheduledAt: values.scheduledAt,
        firstPublishedAt,
        version: sql`${blogPost.version} + 1`,
      })
      .where(eq(blogPost.id, row.id));
  } catch (error) {
    if (isSlugViolation(error)) throw new BlogWriteError(slugTaken(editing.slug));
    // Another write took the pin between the unpin and this update: the caller reloads and retries.
    if (isPinViolation(error)) throw new BlogWriteError(versionConflict);
    throw error;
  }
}

/**
 * The date a publish shows (BLG-005, OD-189): the Publish date field when it is in the past (backdating); an already
 * published post keeps its date unless the field was changed; otherwise `now`.
 */
function publishDateFor(row: Row, now: Date): Date {
  const field = editingOf(row).publishDate;
  const chosen = field ? new Date(field) : null;
  if (chosen && chosen.getTime() <= now.getTime()) {
    if (row.status === "published" && row.publishedAt) {
      // Unchanged field on a published post: keep its date.
      if (chosen.getTime() === row.publishedAt.getTime()) return row.publishedAt;
    }
    return chosen;
  }
  if (!chosen && row.status === "published" && row.publishedAt) return row.publishedAt;
  return now;
}

/** Publish now (BLG-005); version checked. */
export async function writePublish(db: Db, id: string, version: number, now: Date): Promise<void> {
  await db.transaction(async (tx) => {
    await lockSlugs(tx);
    const row = await lockRow(tx, id, version);
    await commitEditing(
      tx,
      row,
      { status: "published", publishedAt: publishDateFor(row, now), scheduledAt: null },
      now,
    );
  });
}

/**
 * Schedule (BLG-006): version checked, `already_published` for a public post, `at` 1 minute..1 year ahead, the
 * blocking checks; then the draft becomes the published columns with `status = scheduled`,
 * `scheduledAt = publishedAt = at`.
 */
export async function writeSchedule(
  db: Db,
  id: string,
  at: Date,
  version: number,
  now: Date,
): Promise<void> {
  await db.transaction(async (tx) => {
    await lockSlugs(tx);
    const row = await lockRow(tx, id, version);
    if (isPublic(row, now)) throw new BlogWriteError(alreadyPublished);
    const issue = scheduleIssue(at, now);
    if (issue) throw new BlogWriteError(validationFailed([{ path: ["at"], message: issue }]));
    await commitEditing(tx, row, { status: "scheduled", publishedAt: at, scheduledAt: at }, now);
  });
}

/**
 * Unschedule (BLG-006): back to `draft` with the scheduled content kept in `draft` (the Publish date back to "When I
 * click Publish"); the committed pin is cleared (the draft keeps the switch). `already_published` when the time has
 * come; a post that is not scheduled is `validation_failed`.
 */
export async function writeUnschedule(
  db: Db,
  id: string,
  version: number,
  now: Date,
): Promise<void> {
  await db.transaction(async (tx) => {
    const row = await lockRow(tx, id, version);
    if (isPublic(row, now)) throw new BlogWriteError(alreadyPublished);
    if (row.status !== "scheduled") {
      throw new BlogWriteError(
        validationFailed([{ path: [], message: "This post is not scheduled" }]),
      );
    }
    const editing = { ...editingOf(row), publishDate: null };
    await tx
      .update(blogPost)
      .set({
        status: "draft",
        draft: { ...editing, wordCount: bodyStats(editing.body).wordCount },
        draftUpdatedAt: now,
        scheduledAt: null,
        // The scheduled time is gone: a post that was public before shows its first public date, never a future one.
        publishedAt: row.firstPublishedAt,
        pinned: false,
        version: sql`${blogPost.version} + 1`,
      })
      .where(eq(blogPost.id, id));
  });
}

/**
 * Discard draft (BLG-007, OD-125): a published or scheduled post with a saved draft goes back to its committed
 * values. Anything else is `validation_failed`. The public content does not change; `updatedAt` is kept.
 */
export async function writeDiscard(db: Db, id: string, version: number): Promise<void> {
  await db.transaction(async (tx) => {
    const row = await lockRow(tx, id, version);
    if (row.status === "draft" || row.draft === null) {
      throw new BlogWriteError(
        validationFailed([{ path: [], message: "There is no draft to discard" }]),
      );
    }
    await tx
      .update(blogPost)
      .set({
        draft: null,
        draftUpdatedAt: null,
        version: sql`${blogPost.version} + 1`,
        updatedAt: sql`${blogPost.updatedAt}`,
      })
      .where(eq(blogPost.id, id));
  });
}

/**
 * Move to drafts (BLG-007): a public post goes back to `draft`, its content kept in `draft` and its pin cleared
 * (in the columns and the draft). A post that is not public is `validation_failed`.
 */
export async function writeUnpublish(
  db: Db,
  id: string,
  version: number,
  now: Date,
): Promise<void> {
  await db.transaction(async (tx) => {
    const row = await lockRow(tx, id, version);
    if (!isPublic(row, now)) {
      throw new BlogWriteError(
        validationFailed([{ path: [], message: "This post is not published" }]),
      );
    }
    const editing = { ...editingOf(row), pinned: false };
    await tx
      .update(blogPost)
      .set({
        status: "draft",
        draft: { ...editing, wordCount: bodyStats(editing.body).wordCount },
        draftUpdatedAt: row.draftUpdatedAt ?? now,
        firstPublishedAt: row.firstPublishedAt ?? row.scheduledAt ?? now,
        scheduledAt: null,
        pinned: false,
        version: sql`${blogPost.version} + 1`,
      })
      .where(eq(blogPost.id, id));
  });
}

const COPY_SUFFIX = " (copy)";

/** `Title` gives `Title (copy)`, cut by code points so the result fits the title limit (BLG-007). */
export function copyTitle(title: string): string {
  const room = BLOG_LIMITS.title - [...COPY_SUFFIX].length;
  return `${[...title].slice(0, room).join("").trimEnd()}${COPY_SUFFIX}`;
}

/**
 * Duplicate (BLG-007): version checked; a never-published draft copy of the editing values (media keys shared),
 * " (copy)" appended to the title, a new unique slug from the original title, unpinned, no Publish date. Returns the
 * new id.
 */
export async function insertDuplicate(db: Db, id: string, version: number): Promise<string> {
  return db.transaction(async (tx) => {
    await lockSlugs(tx);
    const [source] = await tx.select().from(blogPost).where(eq(blogPost.id, id));
    if (!source) throw new BlogWriteError(notFound);
    if (source.version !== version) throw new BlogWriteError(versionConflict);
    const editing = editingOf(source);
    const slug = generateSlug(editing.title || UNTITLED_SLUG, await takenSlugs(tx));
    const copy: BlogPostSnapshotRow = {
      ...editing,
      slug,
      title: editing.title ? copyTitle(editing.title) : "",
      pinned: false,
      publishDate: null,
    };
    const row = await insertRow(tx, {
      ...snapshotToColumns(copy),
      status: "draft",
      draft: null,
      version: 1,
    });
    return row.id;
  });
}

/** Deletes a post (BLG-007), version checked; its redirects cascade. Returns the keys it stored and whether it was public. */
export async function removePost(
  db: Db,
  id: string,
  version: number,
  now: Date,
): Promise<{ keys: Set<string>; wasPublic: boolean }> {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .delete(blogPost)
      .where(and(eq(blogPost.id, id), eq(blogPost.version, version)))
      .returning();
    if (!row) {
      const [exists] = await tx
        .select({ id: blogPost.id })
        .from(blogPost)
        .where(eq(blogPost.id, id));
      throw new BlogWriteError(exists ? versionConflict : notFound);
    }
    return { keys: postRowKeys(row), wasPublic: isPublic(row, now) || row.status === "scheduled" };
  });
}

/**
 * Tags in use (BLG-039 suggestions): the editing tags of every post, one per NFC lower-case key (the first spelling
 * seen wins), most used first, then by name.
 */
export async function readTags(db: Db): Promise<string[]> {
  const rows = await db
    .select({ tags: blogPost.tags, draftTags: sql<string[] | null>`${blogPost.draft} -> 'tags'` })
    .from(blogPost)
    .orderBy(blogPost.createdAt);
  const counts = new Map<string, { label: string; count: number }>();
  for (const row of rows) {
    const tags = row.draftTags ?? row.tags ?? [];
    const seen = new Set<string>();
    for (const tag of tags) {
      const key = tagKey(tag);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const entry = counts.get(key);
      if (entry) entry.count += 1;
      else counts.set(key, { label: tag.trim(), count: 1 });
    }
  }
  return [...counts.values()]
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .map((entry) => entry.label);
}
