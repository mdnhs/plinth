import { and, eq, sql } from "drizzle-orm";
import { unstable_rethrow } from "next/navigation";
import { isUploadKeyReferencedAnywhere } from "@/features/storage";
import type { Db } from "@/server/db/client";
import { profile, siteSettings } from "@/server/db/schema";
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

/** One hero proof stat (Figma `2019:1867` "Proof stats": a Display/Stat value over a Caption label). */
export type HeroProofStat = { value: string; label: string };

type HeroProofStatProvider = () => Promise<HeroProofStat | null>;
const heroProofStatProviders = new Map<string, { order: number; provider: HeroProofStatProvider }>();

/**
 * Registers one hero proof stat source (`OD-84`): the Experience, Projects and GitHub slices each contribute a stat
 * from their own data (Figma order: years building, companies, contributions, case studies). Registering the same
 * `id` again replaces it; `null` removes it.
 */
export function registerHeroProofStat(
  id: string,
  order: number,
  provider: HeroProofStatProvider | null,
): void {
  if (provider) heroProofStatProviders.set(id, { order, provider });
  else heroProofStatProviders.delete(id);
}

/**
 * The hero proof stats from the registered sources, in their order, at most four (the Figma row has four columns).
 * A source that fails or has no data (`null`, empty value or label) is left out, so the row is empty, and the hero
 * hides it, until real data exists. Nothing is ever invented. Next's control-flow errors are rethrown.
 */
export async function resolveHeroProofStats(): Promise<HeroProofStat[]> {
  const entries = [...heroProofStatProviders.values()].sort((a, b) => a.order - b.order);
  const stats = await Promise.all(
    entries.map(async ({ provider }) => {
      try {
        const stat = await provider();
        const value = stat?.value.trim();
        const label = stat?.label.trim();
        return value && label ? { value, label } : null;
      } catch (error) {
        // A Next prerender abort (an error carrying a `digest`, ADM-016) propagates for React to handle.
        unstable_rethrow(error);
        return null;
      }
    }),
  );
  return stats.filter((s): s is HeroProofStat => s !== null).slice(0, 4);
}

export function resolvePublicMediaUrl(
  baseUrl: string | null | undefined,
  key: string | null | undefined,
): string | null {
  if (!baseUrl || !key) return null;
  return `${baseUrl.replace(/\/+$/, "")}/${key.replace(/^\/+/, "")}`;
}

function columnDefault(column: { default?: unknown }): string {
  return typeof column.default === "string" ? column.default : "";
}

/**
 * The neutral starting point of the profile editor and of a draft-only row (`PRO-002`, `PRO-003`): no identity,
 * no links, nothing published. The two button labels and the cover background are not identity but required
 * design values, so they start at the `profile` table's column defaults (one source, `schema/profile.ts`).
 */
export function emptyProfileEditable(): ProfileEditable {
  return {
    fullName: "",
    location: "",
    headline: "",
    tagline: "",
    bio: "",
    avatarKey: null,
    avatarVariants: [],
    resumeKey: null,
    resumeFileName: null,
    resumeSizeBytes: null,
    resumeUploadedAt: null,
    primaryCtaLabel: columnDefault(profile.primaryCtaLabel),
    secondaryCtaLabel: columnDefault(profile.secondaryCtaLabel),
    coverBgKey: columnDefault(profile.coverBgKey) as ProfileEditable["coverBgKey"],
    coverBgConfig: { useBrandColors: true, speed: 40, intensity: 70, pauseOffscreen: true },
    showStatusBadge: true,
    openToWork: false,
    socialLinks: [],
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

/**
 * Reads the published profile for public SSR / API routes (`PRO-002`). Public identity keys off `publishedAt`:
 * no row, a draft-only row (never published) or a missing table all read as `null`, never as invented content.
 */
export async function readPublishedProfile(db: Db): Promise<PublishedProfile | null> {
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
  if (!row?.publishedAt) return null;
  const currentCompany = await resolveCurrentCompany();
  const editable = rowToPublishedEditable(row);
  return {
    ...editable,
    avatarUrl: resolvePublicMediaUrl(storageMeta.publicBaseUrl, editable.avatarKey),
    resumeUrl: resolvePublicMediaUrl(storageMeta.publicBaseUrl, editable.resumeKey),
    publishedAt: row.publishedAt,
    version: row.version,
    updatedAt: row.updatedAt,
    currentCompany,
  };
}

/**
 * True when the profile stores `key`: the published avatar, its variants or the resume, or the same in the saved
 * draft (`PRO-011`). Registered with the storage reference registry from `index.ts`.
 */
export async function profileReferencesUploadKey(db: Db, key: string): Promise<boolean> {
  const [row] = await db
    .select({
      avatarKey: profile.avatarKey,
      avatarVariants: profile.avatarVariants,
      resumeKey: profile.resumeKey,
      draft: profile.draft,
    })
    .from(profile)
    .where(eq(profile.id, ROW_ID));
  const keys = new Set<string>();
  const add = (snapshot: {
    avatarKey: string | null;
    avatarVariants?: { key: string }[] | null;
    resumeKey: string | null;
  }) => {
    if (snapshot.avatarKey) keys.add(snapshot.avatarKey);
    if (snapshot.resumeKey) keys.add(snapshot.resumeKey);
    for (const variant of snapshot.avatarVariants ?? []) keys.add(variant.key);
  };
  if (row) {
    add(row);
    if (row.draft) add(row.draft);
  }
  return keys.has(key);
}

/**
 * True when any feature stores `key` (the profile, a role, the site share image), when a lookup fails or when a
 * source is missing (`PRO-011`, `EXP-005`). Media processing never deletes such a key.
 */
export async function isUploadKeyReferenced(db: Db, key: string): Promise<boolean> {
  return isUploadKeyReferencedAnywhere(db, key);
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

  // Never published: the published projection is empty (a draft-only row holds empty published columns).
  const published = row?.publishedAt ? rowToPublishedEditable(row) : emptyProfileEditable();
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
 * When `version === 0` and no row exists, it creates the row with empty published columns and `publishedAt` null,
 * so a draft save never publishes anything.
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
            ...editableToColumns(emptyProfileEditable()),
            publishedAt: null,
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
