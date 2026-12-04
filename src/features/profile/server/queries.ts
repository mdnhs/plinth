import { and, eq, sql } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { profile, siteSettings } from "@/server/db/schema";
import { PROFILE_DEFAULTS } from "@/server/db/seed";
import { VersionConflictError } from "@/server/errors";
import type {
  AdminProfileState,
  ProfileEditable,
  ProfileVersionedInput,
  PublicProfilePayload,
  PublishedProfile,
} from "../schemas/profile";

const ROW_ID = 1;

type CurrentRoleProvider = () => Promise<{ company: string } | null>;
let currentRoleProvider: CurrentRoleProvider | null = null;

/**
 * Registers an optional provider supplying the owner's current company from the Experience slice (`OD-87`).
 * Returns `null` before Experience lands, in which case non-open-to-work badges stay hidden.
 */
export function registerCurrentRoleProvider(provider: CurrentRoleProvider | null): void {
  currentRoleProvider = provider;
}

export async function resolveCurrentCompany(): Promise<string | null> {
  if (!currentRoleProvider) return null;
  try {
    const role = await currentRoleProvider();
    return role?.company?.trim() || null;
  } catch {
    return null;
  }
}

export function resolvePublicMediaUrl(
  baseUrl: string | null | undefined,
  key: string | null | undefined,
): string | null {
  if (!baseUrl || !key) return null;
  return `${baseUrl.replace(/\/+$/, "")}/${key.replace(/^\/+/, "")}`;
}

export function defaultProfileEditable(): ProfileEditable {
  return {
    fullName: PROFILE_DEFAULTS.fullName,
    location: PROFILE_DEFAULTS.location,
    headline: PROFILE_DEFAULTS.headline,
    tagline: PROFILE_DEFAULTS.tagline,
    bio: PROFILE_DEFAULTS.bio,
    avatarKey: PROFILE_DEFAULTS.avatarKey,
    avatarVariants: [...PROFILE_DEFAULTS.avatarVariants],
    resumeKey: PROFILE_DEFAULTS.resumeKey,
    resumeFileName: PROFILE_DEFAULTS.resumeFileName,
    resumeSizeBytes: PROFILE_DEFAULTS.resumeSizeBytes,
    resumeUploadedAt: PROFILE_DEFAULTS.resumeUploadedAt,
    primaryCtaLabel: PROFILE_DEFAULTS.primaryCtaLabel,
    secondaryCtaLabel: PROFILE_DEFAULTS.secondaryCtaLabel,
    coverBgKey: PROFILE_DEFAULTS.coverBgKey,
    coverBgConfig: { ...PROFILE_DEFAULTS.coverBgConfig },
    showStatusBadge: PROFILE_DEFAULTS.showStatusBadge,
    openToWork: PROFILE_DEFAULTS.openToWork,
    socialLinks: PROFILE_DEFAULTS.socialLinks.map((link) => ({ ...link })),
  };
}

type Row = typeof profile.$inferSelect;

function rowToPublishedEditable(row: Row): ProfileEditable {
  return {
    fullName: row.fullName,
    location: row.location,
    headline: row.headline,
    tagline: row.tagline,
    bio: row.bio,
    avatarKey: row.avatarKey,
    avatarVariants: row.avatarVariants ?? [],
    resumeKey: row.resumeKey,
    resumeFileName: row.resumeFileName,
    resumeSizeBytes: row.resumeSizeBytes,
    resumeUploadedAt: row.resumeUploadedAt ? row.resumeUploadedAt.toISOString() : null,
    primaryCtaLabel: row.primaryCtaLabel,
    secondaryCtaLabel: row.secondaryCtaLabel,
    coverBgKey: row.coverBgKey,
    coverBgConfig: row.coverBgConfig,
    showStatusBadge: row.showStatusBadge,
    openToWork: row.openToWork,
    socialLinks: row.socialLinks ?? [],
  };
}

function editableToColumns(input: ProfileEditable) {
  return {
    fullName: input.fullName,
    location: input.location,
    headline: input.headline,
    tagline: input.tagline,
    bio: input.bio,
    avatarKey: input.avatarKey,
    avatarVariants: input.avatarVariants,
    resumeKey: input.resumeKey,
    resumeFileName: input.resumeFileName,
    resumeSizeBytes: input.resumeSizeBytes,
    resumeUploadedAt: input.resumeUploadedAt ? new Date(input.resumeUploadedAt) : null,
    primaryCtaLabel: input.primaryCtaLabel,
    secondaryCtaLabel: input.secondaryCtaLabel,
    coverBgKey: input.coverBgKey,
    coverBgConfig: input.coverBgConfig,
    showStatusBadge: input.showStatusBadge,
    openToWork: input.openToWork,
    socialLinks: input.socialLinks,
  };
}

async function readStorageMeta(db: Db): Promise<{
  publicBaseUrl: string | null;
  configured: boolean;
}> {
  const [settingsRow] = await db
    .select({
      storageAccountId: siteSettings.storageAccountId,
      storageBucket: siteSettings.storageBucket,
      storageAccessKeyId: siteSettings.storageAccessKeyId,
      storagePublicBaseUrl: siteSettings.storagePublicBaseUrl,
    })
    .from(siteSettings)
    .where(eq(siteSettings.id, ROW_ID));

  const configured = Boolean(
    settingsRow?.storageAccountId &&
      settingsRow?.storageBucket &&
      settingsRow?.storageAccessKeyId &&
      settingsRow?.storagePublicBaseUrl,
  );
  return {
    publicBaseUrl: settingsRow?.storagePublicBaseUrl ?? null,
    configured,
  };
}

function isUndefinedTable(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const record = error as { code?: unknown; cause?: unknown };
  if (record.code === "42P01") return true;
  if (record.cause && typeof record.cause === "object") {
    return (record.cause as { code?: unknown }).code === "42P01";
  }
  return false;
}

/** Reads published profile for public SSR / API routes (`PRO-002`, safe fallback when row/table missing). */
export async function readPublishedProfile(db: Db): Promise<PublishedProfile> {
  let row: Row | undefined;
  let storageMeta = { publicBaseUrl: null as string | null, configured: false };
  try {
    const [rows, meta] = await Promise.all([
      db.select().from(profile).where(eq(profile.id, ROW_ID)),
      readStorageMeta(db),
    ]);
    row = rows[0];
    storageMeta = meta;
  } catch (error) {
    if (!isUndefinedTable(error)) throw error;
  }
  const currentCompany = await resolveCurrentCompany();

  const editable = row ? rowToPublishedEditable(row) : defaultProfileEditable();
  return {
    ...editable,
    avatarUrl: resolvePublicMediaUrl(storageMeta.publicBaseUrl, editable.avatarKey),
    resumeUrl: resolvePublicMediaUrl(storageMeta.publicBaseUrl, editable.resumeKey),
    publishedAt: row?.publishedAt ?? null,
    version: row?.version ?? 0,
    updatedAt: row?.updatedAt ?? null,
    currentCompany,
  };
}

export function toPublicProfilePayload(
  published: PublishedProfile,
  storagePublicBaseUrl?: string | null,
): PublicProfilePayload {
  const baseUrl =
    storagePublicBaseUrl ??
    (published.avatarUrl && published.avatarKey
      ? published.avatarUrl.slice(0, -published.avatarKey.length - 1)
      : published.resumeUrl && published.resumeKey
        ? published.resumeUrl.slice(0, -published.resumeKey.length - 1)
        : null);

  return {
    fullName: published.fullName,
    location: published.location,
    headline: published.headline,
    tagline: published.tagline,
    bio: published.bio,
    avatarUrl: published.avatarUrl,
    avatarVariants: published.avatarVariants
      .map((variant) => {
        const url = resolvePublicMediaUrl(baseUrl, variant.key);
        return url ? { width: variant.width, url } : null;
      })
      .filter((item): item is { width: number; url: string } => item !== null),
    resumeUrl: published.resumeUrl,
    resumeFileName: published.resumeFileName,
    resumeSizeBytes: published.resumeSizeBytes,
    primaryCtaLabel: published.primaryCtaLabel,
    secondaryCtaLabel: published.secondaryCtaLabel,
    coverBgKey: published.coverBgKey,
    coverBgConfig: published.coverBgConfig,
    showStatusBadge: published.showStatusBadge,
    openToWork: published.openToWork,
    currentCompany: published.currentCompany ?? null,
    socialLinks: published.socialLinks.filter((link) => link.enabled),
  };
}

/** Uncached read for `/admin/profile` (`GET /api/admin/profile`). */
export async function readAdminProfile(db: Db): Promise<AdminProfileState> {
  const [[row], storageMeta, currentCompany] = await Promise.all([
    db.select().from(profile).where(eq(profile.id, ROW_ID)),
    readStorageMeta(db),
    resolveCurrentCompany(),
  ]);

  const published = row ? rowToPublishedEditable(row) : defaultProfileEditable();
  const editing = row?.draft ? row.draft : published;

  return {
    editing,
    published,
    hasDraft: Boolean(row?.draft),
    draftUpdatedAt: row?.draftUpdatedAt ?? null,
    publishedAt: row?.publishedAt ?? null,
    version: row?.version ?? 0,
    updatedAt: row?.updatedAt ?? null,
    storagePublicBaseUrl: storageMeta.publicBaseUrl,
    storageConfigured: storageMeta.configured,
    currentCompany,
  };
}

/**
 * Saves uncommitted edits into `profile.draft` without touching published columns (`PRO-003`).
 * When `version === 0` and no row exists, seeds published columns with defaults and sets `draft`.
 */
export async function writeProfileDraft(
  db: Db,
  input: ProfileVersionedInput,
): Promise<AdminProfileState> {
  const now = new Date();
  const [row] =
    input.version === 0
      ? await db
          .insert(profile)
          .values({
            id: ROW_ID,
            ...editableToColumns(defaultProfileEditable()),
            draft: input.profile,
            draftUpdatedAt: now,
            version: 1,
          })
          .onConflictDoNothing()
          .returning()
      : await db
          .update(profile)
          .set({
            draft: input.profile,
            draftUpdatedAt: now,
            version: sql`${profile.version} + 1`,
          })
          .where(and(eq(profile.id, ROW_ID), eq(profile.version, input.version)))
          .returning();

  if (!row) throw new VersionConflictError();
  return readAdminProfile(db);
}

/** Promotes profile values to published columns & clears draft (`PRO-004`). */
export async function writePublishedProfile(
  db: Db,
  input: ProfileVersionedInput,
): Promise<AdminProfileState> {
  const now = new Date();
  const cols = editableToColumns(input.profile);
  const [row] =
    input.version === 0
      ? await db
          .insert(profile)
          .values({
            id: ROW_ID,
            ...cols,
            draft: null,
            draftUpdatedAt: null,
            publishedAt: now,
            version: 1,
          })
          .onConflictDoNothing()
          .returning()
      : await db
          .update(profile)
          .set({
            ...cols,
            draft: null,
            draftUpdatedAt: null,
            publishedAt: now,
            version: sql`${profile.version} + 1`,
          })
          .where(and(eq(profile.id, ROW_ID), eq(profile.version, input.version)))
          .returning();

  if (!row) throw new VersionConflictError();
  return readAdminProfile(db);
}

/** Discards the saved draft so editing resets to published values (`PRO-005`). */
export async function clearProfileDraft(db: Db, version: number): Promise<AdminProfileState> {
  const [row] = await db
    .update(profile)
    .set({
      draft: null,
      draftUpdatedAt: null,
      version: sql`${profile.version} + 1`,
    })
    .where(and(eq(profile.id, ROW_ID), eq(profile.version, version)))
    .returning();

  if (!row) throw new VersionConflictError();
  return readAdminProfile(db);
}
