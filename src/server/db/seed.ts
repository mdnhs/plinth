import type { Db } from "./client";
import {
  homepageLayout,
  profile,
  siteSettings,
  type HomepageSectionRow,
  type ProfileSnapshotRow,
} from "./schema";

/**
 * The documented site settings defaults (SET-001, SET-002): the seed inserts them and `getSiteSettings` returns
 * them when the row is missing. Sample and default data live here only (CLAUDE.md).
 */
export const SITE_SETTINGS_DEFAULTS = {
  mode: "system",
  accent: "green",
  title: "Plinth",
  description: "",
} as const;

/** Default homepage section order and visibility (`SEC-003`). Hero is locked first and not stored here. */
export const HOMEPAGE_LAYOUT_DEFAULTS: readonly HomepageSectionRow[] = [
  { type: "experience", visible: true },
  { type: "github", visible: true },
  { type: "projects", visible: true },
  { type: "stack", visible: true },
  { type: "education", visible: true },
  { type: "blog", visible: true },
];

/** Documented profile defaults (`PRO-001`, `PRO-002`); sample identity lives here only (CLAUDE.md). */
export const PROFILE_DEFAULTS: ProfileSnapshotRow = {
  fullName: "Alex Rivera",
  location: "Lisbon, Portugal",
  headline: "Software Engineer · Web & Mobile",
  tagline:
    "Frontend engineer for booking, travel and commerce products — Next.js, TypeScript, design systems.",
  bio: "I design and build fast, accessible web products from the first sketch to production. Right now I'm focused on clean interfaces, solid APIs, and the small details that make software feel effortless.",
  avatarKey: null,
  avatarVariants: [],
  resumeKey: null,
  resumeFileName: null,
  resumeSizeBytes: null,
  resumeUploadedAt: null,
  primaryCtaLabel: "Contact Me",
  secondaryCtaLabel: "View Resume",
  coverBgKey: "PatternWaves",
  coverBgConfig: {
    useBrandColors: true,
    speed: 40,
    intensity: 70,
    pauseOffscreen: true,
  },
  showStatusBadge: true,
  openToWork: false,
  socialLinks: [
    { id: "social-github", platform: "github", url: "https://github.com/alexrivera", enabled: true },
    {
      id: "social-linkedin",
      platform: "linkedin",
      url: "https://linkedin.com/in/alexrivera",
      enabled: true,
    },
    {
      id: "social-facebook",
      platform: "facebook",
      url: "https://facebook.com/alexrivera",
      enabled: true,
    },
    { id: "social-email", platform: "email", url: "hello@alexrivera.dev", enabled: true },
  ],
};

/** Idempotent: safe to run any number of times. */
export async function seed(db: Db): Promise<void> {
  await db
    .insert(siteSettings)
    .values({ id: 1, ...SITE_SETTINGS_DEFAULTS })
    .onConflictDoNothing();
  await db
    .insert(homepageLayout)
    .values({ id: 1, sections: HOMEPAGE_LAYOUT_DEFAULTS.map((s) => ({ ...s })) })
    .onConflictDoNothing();
  await db
    .insert(profile)
    .values({
      id: 1,
      fullName: PROFILE_DEFAULTS.fullName,
      location: PROFILE_DEFAULTS.location,
      headline: PROFILE_DEFAULTS.headline,
      tagline: PROFILE_DEFAULTS.tagline,
      bio: PROFILE_DEFAULTS.bio,
      avatarKey: PROFILE_DEFAULTS.avatarKey,
      avatarVariants: [],
      resumeKey: PROFILE_DEFAULTS.resumeKey,
      resumeFileName: PROFILE_DEFAULTS.resumeFileName,
      resumeSizeBytes: PROFILE_DEFAULTS.resumeSizeBytes,
      resumeUploadedAt: null,
      primaryCtaLabel: PROFILE_DEFAULTS.primaryCtaLabel,
      secondaryCtaLabel: PROFILE_DEFAULTS.secondaryCtaLabel,
      coverBgKey: PROFILE_DEFAULTS.coverBgKey,
      coverBgConfig: { ...PROFILE_DEFAULTS.coverBgConfig },
      showStatusBadge: PROFILE_DEFAULTS.showStatusBadge,
      openToWork: PROFILE_DEFAULTS.openToWork,
      socialLinks: PROFILE_DEFAULTS.socialLinks.map((link) => ({ ...link })),
      publishedAt: new Date(),
    })
    .onConflictDoNothing();
}
