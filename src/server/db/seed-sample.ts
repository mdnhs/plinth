import { toPlainText } from "../../shared/lib/rich-text/plain-text";
import { RICH_TEXT_MAX_CHARS } from "../../shared/lib/rich-text/schema";
import type { Db } from "./client";
import {
  experience,
  type ExperienceGalleryItemRow,
  type ExperienceSnapshotRow,
  profile,
  type ProfileSnapshotRow,
} from "./schema";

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

/** A sample gallery photo: fictional upload keys in the server-generated shape (no object exists in storage). */
function samplePhoto(n: number, caption: string): ExperienceGalleryItemRow {
  const base = `uploads/2026/5a3e0000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  return {
    id: `sample-photo-${n}`,
    key: `${base}-w1600.webp`,
    variants: [
      { key: `${base}-w480.webp`, width: 480, height: 320 },
      { key: `${base}-w960.webp`, width: 960, height: 640 },
      { key: `${base}-w1600.webp`, width: 1600, height: 1067 },
    ],
    width: 1600,
    height: 1067,
    caption,
  };
}

const paragraph = (text: string) => ({
  type: "paragraph" as const,
  content: [{ type: "text" as const, text }],
});

/** SAMPLE roles (EXP-002): three fictional published roles with galleries, newest first. Never seeded in production. */
export const SAMPLE_EXPERIENCE: ExperienceSnapshotRow[] = [
  {
    slug: "harbor-travel",
    role: "Senior Frontend Engineer",
    company: "Harbor Travel",
    location: "Lisbon, Portugal",
    employmentType: "full-time",
    startMonth: "2025-09",
    endMonth: null,
    isCurrent: true,
    logoKey: null,
    logoVariants: [],
    summary: "Leading the booking web app: search, checkout and the shared design system.",
    details: {
      type: "doc",
      content: [
        paragraph("Rebuilt the search and checkout flows in Next.js with a typed API layer."),
        paragraph("Started the shared design system used by four product teams."),
      ],
    },
    skills: ["Next.js", "TypeScript", "React", "Design systems"],
    gallery: [samplePhoto(1, "Checkout redesign"), samplePhoto(2, "Search results"), samplePhoto(3, "")],
    metaTitle: "",
    metaDescription: "",
    ogImageKey: null,
    showOnHomepage: true,
    showDetailsLink: true,
  },
  {
    slug: "kettle-labs",
    role: "Frontend Engineer",
    company: "Kettle Labs",
    location: "Remote",
    employmentType: "full-time",
    startMonth: "2023-01",
    endMonth: "2025-08",
    isCurrent: false,
    logoKey: null,
    logoVariants: [],
    summary: "Built the merchant dashboard and the storefront theme engine for a commerce platform.",
    details: {
      type: "doc",
      content: [paragraph("Shipped the merchant dashboard and a theme engine used by 2,000 stores.")],
    },
    skills: ["React", "Redux", "Node.js"],
    gallery: [samplePhoto(4, "Merchant dashboard"), samplePhoto(5, "Theme editor")],
    metaTitle: "",
    metaDescription: "",
    ogImageKey: null,
    showOnHomepage: true,
    showDetailsLink: true,
  },
  {
    slug: "kettle-labs-2",
    role: "Frontend Intern",
    company: "Kettle Labs",
    location: "Porto, Portugal",
    employmentType: "internship",
    startMonth: "2022-06",
    endMonth: "2022-12",
    isCurrent: false,
    logoKey: null,
    logoVariants: [],
    summary: "Built internal tools and the first version of the storefront component library.",
    details: { type: "doc", content: [paragraph("Built internal tools for the support team.")] },
    skills: ["React", "CSS"],
    gallery: [samplePhoto(6, "Component library")],
    metaTitle: "",
    metaDescription: "",
    ogImageKey: null,
    showOnHomepage: true,
    showDetailsLink: true,
  },
];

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

  // The sample roles only go into an empty table, so re-running the seed never duplicates them.
  const existing = await db.select({ id: experience.id }).from(experience).limit(1);
  if (existing.length > 0) return;
  const now = new Date();
  await db.insert(experience).values(
    SAMPLE_EXPERIENCE.map((role, position) => ({
      ...structuredClone(role),
      detailsText: toPlainText(role.details, RICH_TEXT_MAX_CHARS),
      status: "published" as const,
      position,
      publishedAt: now,
    })),
  );
}
