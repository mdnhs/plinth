import { cacheLife, cacheTag } from "next/cache";
import type { z } from "zod";
import { getPublishedProfile, readPublishedProfile } from "@/features/profile";
import { getRenderedSections, type RenderedSection } from "@/features/sections";
import { getSiteSettings, readSiteSettings } from "@/features/site-settings";
import { cacheTags, commitAndRevalidate } from "@/server/cache";
import { getDb, type Db } from "@/server/db/client";
import type { SitePageKey } from "@/server/db/schema";
import { VersionConflictError } from "@/server/errors";
import { wordmarkLines } from "../lib/format";
import { isPagePublic } from "../lib/visibility";
import {
  footerInputSchema,
  pageInputSchema,
  type AdminFooter,
  type AdminPage,
  type AdminPagesOverview,
  type ContentPageInput,
  type ContentPageKey,
  type FooterView,
  type NotFoundCopy,
  type PublicPage,
} from "../schemas/pages";
import { getContactHref } from "./contact-link";
import {
  notFound,
  versionConflict,
  type NotFound,
  type PagesFailure,
  type ValidationFailed,
  type VersionConflict,
} from "./errors";
import { buildFooterView } from "./footer";
import { pageKeys } from "./key-references";
import { cleanupPagesMedia, type PagesMediaDeps } from "./media";
import {
  PageMissingError,
  readAdminPageList,
  readFooterRow,
  readNotFoundCopy,
  readPageRow,
  readPublicPage,
  readStorageMeta,
  toAdminPage,
  writeFooter,
  writePage,
  writePageIndexed,
} from "./queries";

export type PagesServiceDeps = { db?: Db };

/** Storage for removing body images a save leaves unreferenced (PGS-007). */
export type PagesWriteDeps = PagesServiceDeps & PagesMediaDeps;

const db = (deps: PagesServiceDeps) => deps.db ?? getDb();

/** The one tag the public page and footer reads carry (PGS-002); writes that can change the site revalidate it. */
const PUBLIC_TAGS = [cacheTags.pages];

/** Revalidates `pages` after `work` committed (read-your-writes before the answer). */
const commitPublic = <T>(work: () => Promise<T>) => commitAndRevalidate(PUBLIC_TAGS, work);

/** Validates with `schema`, or answers `validation_failed` with field paths (PGS-006). */
function parse<T>(schema: z.ZodType<T>, value: unknown): { ok: true; input: T } | ValidationFailed {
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

/**
 * One public content page (PGS-002), cached and tagged `pages` (and `site-settings`, whose media base URL the body
 * images use). Null unless the page is public (PGS-008); null without the table.
 */
export async function getPublicPage(key: ContentPageKey): Promise<PublicPage | null> {
  "use cache";
  cacheTag(cacheTags.pages, cacheTags.siteSettings);
  cacheLife("max");
  return readPublicPage(getDb(), key);
}

/** The 404 title and message (PGS-002, PGS-071), cached and tagged `pages`; the drawn copy for empty fields. */
export async function getNotFoundCopy(): Promise<NotFoundCopy> {
  "use cache";
  cacheTag(cacheTags.pages);
  cacheLife("max");
  return readNotFoundCopy(getDb());
}

export type FooterReadDeps = {
  readFooter?: () => Promise<
    Pick<AdminFooter, "wordmark" | "copyrightHolder" | "licenseLabel" | "licenseUrl">
  >;
  readFullName?: () => Promise<string | null>;
  readSiteTitle?: () => Promise<string>;
  readSections?: () => Promise<RenderedSection[]>;
  readPage?: (key: ContentPageKey) => Promise<PublicPage | null>;
  readContactHref?: () => Promise<string | null>;
  now?: () => Date;
};

/**
 * The footer view from its reads (PGS-060..PGS-065). The defaults are the cached, tagged reads: the footer row, the
 * published profile, the site settings, the rendered sections (PGS-063), the three public pages through the
 * visibility rule (PGS-008) and the contact link (PGS-064).
 */
export async function readFooterView(deps: FooterReadDeps = {}): Promise<FooterView> {
  const [footer, fullName, siteTitle, sections, about, privacy, terms, contactHref] =
    await Promise.all([
      (deps.readFooter ?? (() => readFooterRow(getDb())))(),
      (deps.readFullName ?? (async () => (await getPublishedProfile())?.fullName ?? null))(),
      (deps.readSiteTitle ?? (async () => (await getSiteSettings()).title))(),
      (deps.readSections ?? (() => getRenderedSections()))(),
      (deps.readPage ?? getPublicPage)("about"),
      (deps.readPage ?? getPublicPage)("privacy"),
      (deps.readPage ?? getPublicPage)("terms"),
      (deps.readContactHref ?? getContactHref)(),
    ]);
  return buildFooterView({
    footer,
    fullName,
    siteTitle,
    sections,
    public: { about: about !== null, privacy: privacy !== null, terms: terms !== null },
    contactHref,
    year: (deps.now?.() ?? new Date()).getUTCFullYear(),
  });
}

/**
 * The site footer (PGS-002), cached. Tagged `pages`, `profile`, `homepage-layout` and `site-settings`; the section
 * presence and contact providers read cached, tagged reads inside this scope, so their tags apply too. Expires daily,
 * because the copyright year changes.
 */
export async function getFooter(): Promise<FooterView> {
  "use cache";
  cacheTag(cacheTags.pages, cacheTags.profile, cacheTags.homepageLayout, cacheTags.siteSettings);
  cacheLife("days");
  return readFooterView();
}

/**
 * The uncached admin state (PGS-020, PGS-031, PGS-032): the four pages in order, the footer, and the placeholders the
 * footer card shows (the full name, the site title and the derived wordmark lines).
 */
export async function readAdminPages(deps: PagesServiceDeps = {}): Promise<AdminPagesOverview> {
  const database = db(deps);
  const [pages, footer, profile, settings, meta] = await Promise.all([
    readAdminPageList(database),
    readFooterRow(database),
    readPublishedProfile(database),
    readSiteSettings(database),
    readStorageMeta(database),
  ]);
  const fullName = profile?.fullName ?? "";
  return {
    pages,
    footer,
    placeholders: {
      fullName,
      siteTitle: settings.title,
      wordmark: wordmarkLines(null, fullName, settings.title),
    },
    storageConfigured: meta.configured,
    mediaBaseUrl: meta.publicBaseUrl,
  };
}

/** The uncached admin state of one page (PGS-033); the defaults with version 0 when it has no row. */
export async function readAdminPage(
  key: SitePageKey,
  deps: PagesServiceDeps = {},
): Promise<AdminPage> {
  return toAdminPage(key, await readPageRow(db(deps), key));
}

/** Removes the body images a save dropped (PGS-007). Runs after the commit and the revalidation; never throws. */
async function cleanup(
  before: Set<string>,
  after: Set<string>,
  deps: PagesWriteDeps,
): Promise<void> {
  if (before.size === 0) return;
  try {
    await cleanupPagesMedia(before, after, { ...deps, db: db(deps) });
  } catch (error) {
    console.error("pages save: media cleanup skipped", error);
  }
}

/**
 * Saves a page (PGS-004, PGS-006): Save publishes (OD-210). The version must be current (0 creates the row;
 * `version_conflict` otherwise, nothing written). Revalidates `pages` before the answer whenever the page is or was
 * public (the 404 copy always is); a hidden page that stays hidden revalidates nothing. Body images the save dropped
 * are then cleaned up (PGS-007).
 */
export async function savePage(
  key: SitePageKey,
  value: unknown,
  version: number,
  deps: PagesWriteDeps = {},
): Promise<{ ok: true; page: AdminPage } | ValidationFailed | VersionConflict> {
  const parsed = parse(pageInputSchema(key), value);
  if (!parsed.ok) return parsed;
  const database = db(deps);
  const before = await readPageRow(database, key);
  if ((before?.version ?? 0) !== version) return versionConflict;
  const wasPublic = isPagePublic(before);
  const input = parsed.input as Partial<ContentPageInput> & { intro: string };
  const willBePublic = isPagePublic({
    key,
    visible: input.visible ?? false,
    intro: input.intro,
    body: input.body ?? null,
  });
  // The write is version checked, so the state read above is the state it replaces.
  const write = () => writePage(database, key, parsed.input, version);
  let written: Awaited<ReturnType<typeof writePage>>;
  try {
    written = wasPublic || willBePublic ? await commitPublic(write) : await write();
  } catch (error) {
    if (error instanceof VersionConflictError) return versionConflict;
    throw error;
  }
  if (before) await cleanup(pageKeys(before), pageKeys(written.after), deps);
  return { ok: true, page: toAdminPage(key, written.after) };
}

/**
 * The SEO card's "In Google" switch (PGS-101): version checked, a page without a row is `not_found`. Revalidates
 * `pages` while the page is public. The content date is kept (OD-213).
 */
export async function setPageIndexed(
  key: ContentPageKey,
  indexed: boolean,
  version: number,
  deps: PagesServiceDeps = {},
): Promise<{ ok: true; page: AdminPage } | NotFound | VersionConflict> {
  const database = db(deps);
  const before = await readPageRow(database, key);
  if (!before) return notFound;
  if (before.version !== version) return versionConflict;
  const write = () => writePageIndexed(database, key, indexed, version);
  try {
    const { after } = isPagePublic(before) ? await commitPublic(write) : await write();
    return { ok: true, page: toAdminPage(key, after) };
  } catch (error) {
    if (error instanceof PageMissingError) return notFound;
    if (error instanceof VersionConflictError) return versionConflict;
    throw error;
  }
}

/**
 * Saves the footer (PGS-005): the single row is upserted when `version` is current (0 before the first save;
 * `version_conflict` otherwise, nothing written), the version bumped and `pages` revalidated before the answer.
 */
export async function saveFooter(
  value: unknown,
  version: number,
  deps: PagesServiceDeps = {},
): Promise<{ ok: true; footer: AdminFooter } | ValidationFailed | VersionConflict> {
  const parsed = parse(footerInputSchema, value);
  if (!parsed.ok) return parsed;
  try {
    const footer = await commitPublic(() => writeFooter(db(deps), parsed.input, version));
    return { ok: true, footer };
  } catch (error) {
    if (error instanceof VersionConflictError) return versionConflict;
    throw error;
  }
}

export type { PagesFailure };
