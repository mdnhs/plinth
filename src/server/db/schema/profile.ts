import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export type SocialPlatform = "github" | "linkedin" | "facebook" | "x" | "website" | "email";

export type ProfileMediaVariant = {
  width: number;
  key: string;
};

export type CoverBgConfigRow = {
  useBrandColors: boolean;
  speed: number;
  intensity: number;
  pauseOffscreen: boolean;
};

export type ProfileSocialLinkRow = {
  id: string;
  platform: SocialPlatform;
  url: string;
  enabled: boolean;
};

export type ProfileSnapshotRow = {
  fullName: string;
  location: string;
  headline: string;
  tagline: string;
  bio: string;
  avatarKey: string | null;
  avatarVariants: ProfileMediaVariant[];
  resumeKey: string | null;
  resumeFileName: string | null;
  resumeSizeBytes: number | null;
  resumeUploadedAt: string | null;
  primaryCtaLabel: string;
  secondaryCtaLabel: string;
  coverBgKey: string;
  coverBgConfig: CoverBgConfigRow;
  showStatusBadge: boolean;
  openToWork: boolean;
  socialLinks: ProfileSocialLinkRow[];
};

/**
 * Single-row owner profile & hero configuration (`PRO-001`). Published columns power public
 * reads via `cacheTags.profile`; the nullable `draft` JSONB holds uncommitted draft edits.
 */
export const profile = pgTable(
  "profile",
  {
    id: smallint("id").primaryKey().default(1),
    fullName: text("full_name").notNull(),
    location: text("location").notNull().default(""),
    headline: text("headline").notNull().default(""),
    tagline: text("tagline").notNull().default(""),
    bio: text("bio").notNull().default(""),
    avatarKey: text("avatar_key"),
    avatarVariants: jsonb("avatar_variants").$type<ProfileMediaVariant[]>().notNull().default([]),
    resumeKey: text("resume_key"),
    resumeFileName: text("resume_file_name"),
    resumeSizeBytes: integer("resume_size_bytes"),
    resumeUploadedAt: timestamp("resume_uploaded_at", { withTimezone: true }),
    primaryCtaLabel: text("primary_cta_label").notNull().default("Contact Me"),
    secondaryCtaLabel: text("secondary_cta_label").notNull().default("View Resume"),
    coverBgKey: text("cover_bg_key").notNull().default("PatternWaves"),
    coverBgConfig: jsonb("cover_bg_config").$type<CoverBgConfigRow>().notNull(),
    showStatusBadge: boolean("show_status_badge").notNull().default(true),
    openToWork: boolean("open_to_work").notNull().default(false),
    socialLinks: jsonb("social_links").$type<ProfileSocialLinkRow[]>().notNull().default([]),
    draft: jsonb("draft").$type<ProfileSnapshotRow | null>(),
    draftUpdatedAt: timestamp("draft_updated_at", { withTimezone: true }),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    version: integer("version").notNull().default(1),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [check("profile_single_row", sql`${table.id} = 1`)],
);

