import type { Db } from "./client";
import { profile, type ProfileSnapshotRow } from "./schema";

/**
 * SAMPLE content for tests and local development only (CLAUDE.md: sample data lives in seed scripts only).
 * It is a fictional identity: never seed it into production. Runtime code never imports this module
 * (`src/server/db/seed.test.ts` checks that); `pnpm db:seed:test` seeds it into the Neon test branch, and
 * `scripts/db-seed.mts --sample` refuses any database without the test marker.
 */
export const SAMPLE_PROFILE: ProfileSnapshotRow = {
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

/** Inserts the sample profile as a published row (`id = 1`) when no profile exists yet. Idempotent. */
export async function seedSample(db: Db): Promise<void> {
  const { resumeUploadedAt, coverBgConfig, socialLinks, avatarVariants, ...rest } = SAMPLE_PROFILE;
  await db
    .insert(profile)
    .values({
      id: 1,
      ...rest,
      avatarVariants: avatarVariants.map((v) => ({ ...v })),
      resumeUploadedAt: resumeUploadedAt ? new Date(resumeUploadedAt) : null,
      coverBgConfig: { ...coverBgConfig },
      socialLinks: socialLinks.map((link) => ({ ...link })),
      publishedAt: new Date(),
    })
    .onConflictDoNothing();
}
