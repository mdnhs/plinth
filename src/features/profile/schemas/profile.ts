import { z } from "zod";
import { coverBackgroundSlugs } from "@/features/cover-backgrounds";
import type {
  CoverBgConfigRow,
  ProfileMediaVariant,
  ProfileSocialLinkRow,
  SocialPlatform,
} from "@/server/db/schema";

export const socialPlatforms = [
  "github",
  "linkedin",
  "facebook",
  "x",
  "website",
  "email",
] as const satisfies readonly SocialPlatform[];

export const uploadKeySchema = z
  .string()
  .regex(/^uploads\/[A-Za-z0-9/._-]+$/, "Invalid uploaded object key")
  .max(512);

export const mediaVariantSchema = z.strictObject({
  width: z.number().int().positive().max(4096),
  key: uploadKeySchema,
});

export const coverBgConfigSchema = z.strictObject({
  useBrandColors: z.boolean(),
  speed: z.number().int().min(0).max(100),
  intensity: z.number().int().min(0).max(100),
  pauseOffscreen: z.boolean(),
});

const safeWebUrl = z
  .string()
  .trim()
  .min(1, "Link URL is required")
  .max(512, "Link URL is too long")
  .refine((raw) => {
    try {
      const url = new URL(raw);
      return url.protocol === "https:" || url.protocol === "http:";
    } catch {
      return false;
    }
  }, "Enter a valid https:// or http:// URL");

const safeEmailOrMailto = z
  .string()
  .trim()
  .min(1, "Email is required")
  .max(254, "Email is too long")
  .refine((raw) => {
    const address = raw.startsWith("mailto:") ? raw.slice(7) : raw;
    return z.string().email().safeParse(address).success;
  }, "Enter a valid email address");

export const socialLinkSchema = z
  .strictObject({
    id: z.string().trim().min(1).max(64),
    platform: z.enum(socialPlatforms),
    url: z.string().trim().min(1, "Enter a URL or email").max(512),
    enabled: z.boolean(),
  })
  .superRefine((val, ctx) => {
    const res =
      val.platform === "email"
        ? safeEmailOrMailto.safeParse(val.url)
        : safeWebUrl.safeParse(val.url);
    if (!res.success) {
      ctx.addIssue({
        code: "custom",
        path: ["url"],
        message: res.error.issues[0]?.message ?? "Invalid link value",
      });
    }
  });

export const coverBgKeySchema = z.enum(coverBackgroundSlugs);

export const profileEditableSchema = z.strictObject({
  fullName: z.string().trim().min(1, "Full name is required").max(80, "Keep name under 80 chars"),
  location: z.string().trim().max(80, "Keep location under 80 chars"),
  headline: z.string().trim().max(48, "Keep headline under 48 characters"),
  tagline: z.string().trim().max(160, "Keep hero tagline under 160 characters"),
  bio: z.string().trim().max(280, "Keep short bio under 280 characters"),
  avatarKey: uploadKeySchema.nullable(),
  avatarVariants: z.array(mediaVariantSchema).max(6),
  resumeKey: uploadKeySchema.nullable(),
  resumeFileName: z.string().trim().max(255).nullable(),
  resumeSizeBytes: z.number().int().positive().max(10 * 1024 * 1024).nullable(),
  resumeUploadedAt: z.string().datetime().nullable(),
  primaryCtaLabel: z
    .string()
    .trim()
    .min(1, "Primary button label is required")
    .max(32, "Keep label under 32 characters"),
  secondaryCtaLabel: z
    .string()
    .trim()
    .min(1, "Secondary button label is required")
    .max(32, "Keep label under 32 characters"),
  coverBgKey: coverBgKeySchema,
  coverBgConfig: coverBgConfigSchema,
  showStatusBadge: z.boolean(),
  openToWork: z.boolean(),
  socialLinks: z.array(socialLinkSchema).max(10, "Keep at most 10 social links"),
});

export const profileVersionedInputSchema = z.strictObject({
  version: z.number().int().min(0),
  profile: profileEditableSchema,
});

export const profileDiscardInputSchema = z.strictObject({
  version: z.number().int().min(1),
});

export const mediaProcessInputSchema = z.strictObject({
  key: uploadKeySchema,
  kind: z.enum(["avatar", "resume"]),
  fileName: z.string().trim().min(1).max(255).optional(),
});

export type ProfileEditable = z.infer<typeof profileEditableSchema>;
export type ProfileVersionedInput = z.infer<typeof profileVersionedInputSchema>;
export type MediaProcessInput = z.infer<typeof mediaProcessInputSchema>;

export type PublishedProfile = ProfileEditable & {
  avatarUrl: string | null;
  resumeUrl: string | null;
  publishedAt: Date | null;
  version: number;
  updatedAt: Date | null;
  /** Resolved from an optional current role provider (`OD-87`), null until Experience lands. */
  currentCompany?: string | null;
};

export type AdminProfileState = {
  /** Currently active editor values (`draft ?? published`). */
  editing: ProfileEditable;
  /** Published snapshot for comparison or fallback. */
  published: ProfileEditable;
  hasDraft: boolean;
  draftUpdatedAt: Date | null;
  publishedAt: Date | null;
  version: number;
  updatedAt: Date | null;
  /** Public base URL from storage settings for resolving avatar/resume previews cleanly. */
  storagePublicBaseUrl: string | null;
  storageConfigured: boolean;
  /** Resolved current company from Experience slice if present (`OD-87`). */
  currentCompany: string | null;
};

export type PublicProfilePayload = {
  fullName: string;
  location: string;
  headline: string;
  tagline: string;
  bio: string;
  avatarUrl: string | null;
  avatarVariants: Array<{ width: number; url: string }>;
  resumeUrl: string | null;
  resumeFileName: string | null;
  resumeSizeBytes: number | null;
  primaryCtaLabel: string;
  secondaryCtaLabel: string;
  coverBgKey: string;
  coverBgConfig: CoverBgConfigRow;
  showStatusBadge: boolean;
  openToWork: boolean;
  currentCompany: string | null;
  socialLinks: ProfileSocialLinkRow[];
};

export type MediaVariantOutput = ProfileMediaVariant;

