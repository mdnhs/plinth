import { and, eq, sql } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { siteFooter, sitePages, siteSettings, type SitePageKey } from "@/server/db/schema";
import { VersionConflictError } from "@/server/errors";
import { sameJson } from "@/shared/lib/rich-text/equal";
import { toPlainText } from "@/shared/lib/rich-text/plain-text";
import { RICH_TEXT_MAX_CHARS } from "@/shared/lib/rich-text/schema";
import { isPagePublic, wouldBePublic } from "../lib/visibility";
import {
  ABOUT_OPTIONS_DEFAULTS,
  NOT_FOUND_DEFAULTS,
  PAGE_KEYS,
  PAGE_PATHS,
  isContentPageKey,
  type AdminFooter,
  type AdminPage,
  type ContentPageInput,
  type ContentPageKey,
  type FooterValues,
  type NotFoundCopy,
  type PageInput,
  type PublicPage,
} from "../schemas/pages";
import { isUndefinedTable } from "./errors";

export type PageRow = typeof sitePages.$inferSelect;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Executor = Db | Tx;

/** The "In Google" switch of a page without a row (PGS-101: only stored pages have an SEO row). */
export class PageMissingError extends Error {
  constructor() {
    super("Page not found");
    this.name = "PageMissingError";
  }
}

/** The stored row of one page, or null when it has none or the table is missing (PGS-002, never throws for that). */
export async function readPageRow(db: Executor, key: SitePageKey): Promise<PageRow | null> {
  try {
    const [row] = await db.select().from(sitePages).where(eq(sitePages.key, key));
    return row ?? null;
  } catch (error) {
    if (isUndefinedTable(error)) return null;
    throw error;
  }
}

/** Every stored page row by key (none when the table is missing). */
async function readPageRows(db: Executor): Promise<Map<SitePageKey, PageRow>> {
  try {
    const rows = await db.select().from(sitePages);
    return new Map(rows.map((row) => [row.key, row]));
  } catch (error) {
    if (isUndefinedTable(error)) return new Map();
    throw error;
  }
}

/** The footer row as the admin edits it; the fallbacks (all null) with version 0 when it is missing (PGS-002). */
export async function readFooterRow(db: Executor): Promise<AdminFooter> {
  try {
    const [row] = await db.select().from(siteFooter).where(eq(siteFooter.id, 1));
    if (row) return toAdminFooter(row);
  } catch (error) {
    if (!isUndefinedTable(error)) throw error;
  }
  return {
    wordmark: null,
    copyrightHolder: null,
    licenseLabel: null,
    licenseUrl: null,
    version: 0,
  };
}

function toAdminFooter(row: typeof siteFooter.$inferSelect): AdminFooter {
  return {
    wordmark: row.wordmark,
    copyrightHolder: row.copyrightHolder,
    licenseLabel: row.licenseLabel,
    licenseUrl: row.licenseUrl,
    version: row.version,
  };
}

/** The media base URL rich text images are served from, and whether storage is set up (RTE-004). */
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

const iso = (date: Date | null): string | null => (date ? date.toISOString() : null);

/** The admin view of one page (PGS-031, PGS-033): a missing row reads as the defaults with version 0. */
export function toAdminPage(key: SitePageKey, row: PageRow | null): AdminPage {
  const base = {
    key,
    exists: row !== null,
    title: row?.title ?? "",
    intro: row?.intro ?? "",
    body: row?.body ?? null,
    visible: row?.visible ?? false,
    options: key === "about" ? { ...ABOUT_OPTIONS_DEFAULTS, ...(row?.options ?? {}) } : null,
    metaTitle: row?.metaTitle ?? null,
    metaDescription: row?.metaDescription ?? null,
    indexed: row?.indexed ?? true,
    contentUpdatedAt: iso(row?.contentUpdatedAt ?? null),
    version: row?.version ?? 0,
  };
  const isPublic = isPagePublic(base);
  return {
    ...base,
    public: isPublic,
    status: isPublic ? "published" : wouldBePublic(base) ? "hidden" : "empty",
    path: isContentPageKey(key) ? PAGE_PATHS[key] : null,
  };
}

/** Every page in the fixed admin order (PGS-031), uncached. */
export async function readAdminPageList(db: Executor): Promise<AdminPage[]> {
  const rows = await readPageRows(db);
  return PAGE_KEYS.map((key) => toAdminPage(key, rows.get(key) ?? null));
}

/**
 * One content page as the public read returns it (PGS-002), or null unless it is public (PGS-008). The body keeps its
 * upload keys next to the media base URL; the API payload resolves them (`toPagePayload`).
 */
export function toPublicPage(
  key: ContentPageKey,
  row: PageRow | null,
  mediaBaseUrl: string | null,
): PublicPage | null {
  if (!row || !isPagePublic(row)) return null;
  return {
    key,
    title: row.title,
    intro: row.intro,
    body: row.body ?? null,
    bodyText: row.bodyText,
    contentUpdatedAt: iso(row.contentUpdatedAt),
    options: key === "about" ? { ...ABOUT_OPTIONS_DEFAULTS, ...(row.options ?? {}) } : null,
    seo: { metaTitle: row.metaTitle, metaDescription: row.metaDescription, indexed: row.indexed },
    mediaBaseUrl,
  };
}

/** The public read of one content page (PGS-002): null while not public, or without the table. */
export async function readPublicPage(db: Db, key: ContentPageKey): Promise<PublicPage | null> {
  const row = await readPageRow(db, key);
  if (!row || !isPagePublic(row)) return null;
  const meta = await readStorageMeta(db);
  return toPublicPage(key, row, meta.publicBaseUrl);
}

/** The 404 copy (PGS-002, OD-218): each empty or missing field reads as the drawn copy. */
export async function readNotFoundCopy(db: Db): Promise<NotFoundCopy> {
  const row = await readPageRow(db, "not_found");
  return {
    title: row?.title.trim() || NOT_FOUND_DEFAULTS.title,
    message: row?.intro.trim() || NOT_FOUND_DEFAULTS.message,
  };
}

/** Creates the page row with the defaults (version 0) when it is missing, so `version: 0` creates it (PGS-004). */
async function ensurePageRow(tx: Tx, key: SitePageKey): Promise<void> {
  await tx.insert(sitePages).values({ key }).onConflictDoNothing();
}

/** The stored row, locked for the rest of the transaction. */
async function lockPageRow(tx: Tx, key: SitePageKey): Promise<PageRow> {
  const [row] = await tx.select().from(sitePages).where(eq(sitePages.key, key)).for("update");
  if (!row) throw new Error("page row missing after ensure");
  return row;
}

/** Whether a save changes what the "Last updated" date stands for (OD-213): the title, intro or body. */
function contentChanged(before: PageRow, input: PageInput, body: unknown): boolean {
  return (
    before.title !== input.title ||
    before.intro !== input.intro ||
    !sameJson(before.body ?? null, body ?? null)
  );
}

/**
 * Writes one page (PGS-004) when `version` is its current version (0 before the first save), creating the row on
 * first use, and bumps the version. `content_updated_at` moves only when the title, intro or body change (OD-213);
 * the 404 copy has no date. Returns the row before and after the write (`RETURNING`, never a later read).
 * `VersionConflictError` for a stale version; nothing is written then.
 */
export async function writePage(
  db: Db,
  key: SitePageKey,
  input: PageInput,
  version: number,
): Promise<{ before: PageRow | null; after: PageRow }> {
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ key: sitePages.key })
      .from(sitePages)
      .where(eq(sitePages.key, key));
    await ensurePageRow(tx, key);
    const current = await lockPageRow(tx, key);
    if (current.version !== version) throw new VersionConflictError();
    const before = existing ? current : null;
    let values: Partial<typeof sitePages.$inferInsert>;
    if (key === "not_found") {
      values = { title: input.title, intro: input.intro };
    } else {
      const content = input as ContentPageInput;
      const body = content.body ?? null;
      values = {
        title: content.title,
        intro: content.intro,
        body,
        bodyText: body ? toPlainText(body, RICH_TEXT_MAX_CHARS) : "",
        visible: content.visible,
        // An About save without options keeps the stored switches (the defaults on first save).
        options:
          key === "about"
            ? { ...ABOUT_OPTIONS_DEFAULTS, ...(current.options ?? {}), ...(content.options ?? {}) }
            : null,
        metaTitle: content.metaTitle,
        metaDescription: content.metaDescription,
        indexed: content.indexed,
        ...(contentChanged(current, content, body) ? { contentUpdatedAt: new Date() } : {}),
      };
    }
    const [after] = await tx
      .update(sitePages)
      .set({ ...values, version: sql`${sitePages.version} + 1` })
      .where(and(eq(sitePages.key, key), eq(sitePages.version, version)))
      .returning();
    if (!after) throw new VersionConflictError();
    return { before, after };
  });
}

/**
 * Sets "In Google" of one stored content page (PGS-101) when `version` is current, and bumps the version. The
 * content date is kept (OD-213). `PageMissingError` without a row, `VersionConflictError` for a stale version.
 */
export async function writePageIndexed(
  db: Db,
  key: ContentPageKey,
  indexed: boolean,
  version: number,
): Promise<{ before: PageRow; after: PageRow }> {
  return db.transaction(async (tx) => {
    const [before] = await tx.select().from(sitePages).where(eq(sitePages.key, key)).for("update");
    if (!before) throw new PageMissingError();
    if (before.version !== version) throw new VersionConflictError();
    const [after] = await tx
      .update(sitePages)
      .set({ indexed, version: sql`${sitePages.version} + 1` })
      .where(and(eq(sitePages.key, key), eq(sitePages.version, version)))
      .returning();
    if (!after) throw new VersionConflictError();
    return { before, after };
  });
}

/**
 * Writes the footer (PGS-005) when `version` is current (0 before the first save), creating the single row on first
 * use, and bumps it. Returns the values this write stored. `VersionConflictError` for a stale version.
 */
export async function writeFooter(
  db: Db,
  values: FooterValues,
  version: number,
): Promise<AdminFooter> {
  return db.transaction(async (tx) => {
    await tx.insert(siteFooter).values({ id: 1 }).onConflictDoNothing();
    const [row] = await tx
      .update(siteFooter)
      .set({ ...values, version: sql`${siteFooter.version} + 1` })
      .where(and(eq(siteFooter.id, 1), eq(siteFooter.version, version)))
      .returning();
    if (!row) throw new VersionConflictError("The footer changed; reload and try again");
    return toAdminFooter(row);
  });
}
