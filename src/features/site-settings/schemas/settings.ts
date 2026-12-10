import { z } from "zod";
import { customAccentPattern, themeAccents } from "@/shared/lib/theme";
import { originalUploadKeySchema } from "@/shared/lib/upload-key";

export const settingsModes = ["light", "dark", "system"] as const;
export const settingsAccents = themeAccents;

const title = z.string().trim().min(1, "Site title is required").max(80);
const description = z.string().trim().max(160, "Keep meta description under 160 characters");
const contactEmail = z.string().trim().max(254).email("Enter a valid email address").nullable();

const metaTitle = z.string().trim().max(60, "Keep meta title under 60 characters").nullable();
/** Share image: a server-generated upload key only (no dot segments or free-form names). */
const ogImageKey = originalUploadKeySchema.nullable();
const titleTemplate = z
  .string()
  .trim()
  .min(2)
  .max(80)
  .refine((val) => val.includes("%s"), "Title template must include %s")
  .nullable();

/** Cloudflare account id: 32 lowercase hex characters. */
const accountId = z.string().regex(/^[a-f0-9]{32}$/, "Must be a 32-character hex account id");
/** S3/R2 bucket rules: 3 to 63 chars, lowercase letters, digits and hyphens, starting and ending alphanumeric. */
const bucket = z
  .string()
  .regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/, "3 to 63 lowercase letters, digits or hyphens");
const accessKeyId = z
  .string()
  .regex(/^[A-Za-z0-9]{16,128}$/, "Must be 16 to 128 letters or digits");
const publicBaseUrl = z
  .string()
  .max(2048)
  .refine((raw) => {
    try {
      const url = new URL(raw);
      return (
        url.protocol === "https:" &&
        !url.username &&
        !url.password &&
        !url.search &&
        !url.hash &&
        raw.startsWith("https://")
      );
    } catch {
      return false;
    }
  }, "Must be an https URL without credentials, query or fragment");
/** GitHub usernames: up to 39 alphanumerics or single hyphens, not starting or ending with one. */
export const githubUsername = z
  .string()
  .regex(/^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/, "Not a valid GitHub username");

const storageSchema = z.strictObject({
  accountId: accountId.nullable(),
  bucket: bucket.nullable(),
  accessKeyId: accessKeyId.nullable(),
  publicBaseUrl: publicBaseUrl.nullable(),
});
const githubSchema = z.strictObject({ username: githubUsername.nullable() });
const seoSchema = z.strictObject({
  metaTitle,
  ogImageKey,
  titleTemplate,
  indexingEnabled: z.boolean(),
  sitemapEnabled: z.boolean(),
  structuredDataEnabled: z.boolean(),
  canonicalEnabled: z.boolean(),
});

/** Every editable settings field (SET-003, SET-008, SET-030..041, SEO-027..028). */
export const settingsSchema = z.strictObject({
  mode: z.enum(settingsModes),
  accent: z.enum(settingsAccents),
  accentCustom: z.string().regex(customAccentPattern, "Use a #rrggbb colour").nullable(),
  title,
  description,
  contactEmail,
  storage: storageSchema,
  seo: seoSchema,
  github: githubSchema,
});
export type SettingsInput = z.infer<typeof settingsSchema>;

/** PATCH body: any subset of fields plus the `version` the client last read (0 means "no row yet"). */
export const settingsPatchSchema = z
  .strictObject({
    mode: settingsSchema.shape.mode.optional(),
    accent: settingsSchema.shape.accent.optional(),
    accentCustom: settingsSchema.shape.accentCustom.optional(),
    title: title.optional(),
    description: description.optional(),
    contactEmail: contactEmail.optional(),
    storage: storageSchema.partial().optional(),
    seo: seoSchema.partial().optional(),
    github: githubSchema.partial().optional(),
    version: z.number().int().min(0).max(2_147_483_647),
  })
  .refine(
    (patch) =>
      Object.entries(patch).some(
        ([key, value]) =>
          key !== "version" &&
          value !== undefined &&
          // A nested object counts only when it sets at least one field.
          (typeof value !== "object" || value === null || Object.keys(value).length > 0),
      ),
    "Nothing to update",
  );
export type SettingsPatch = z.infer<typeof settingsPatchSchema>;

export type SiteSettings = SettingsInput & {
  storageCheck: { ok: boolean | null; reason: string | null };
  /** 0 when the row does not exist yet. */
  version: number;
  updatedAt: Date | null;
};

export type PublicSettings = Pick<
  SiteSettings,
  "mode" | "accent" | "accentCustom" | "title" | "description"
>;

/** Explicit pick: nothing but these four fields ever leaves the public route (SET-005). */
export function toPublicSettings(settings: SiteSettings): PublicSettings {
  return {
    mode: settings.mode,
    accent: settings.accent,
    accentCustom: settings.accentCustom,
    title: settings.title,
    description: settings.description,
  };
}

/** The only secret keys Settings owns (SET-007, PLT-014); other names are rejected in the path. */
export const secretKeys = ["github.token", "storage.r2.secretAccessKey"] as const;
export type SecretKey = (typeof secretKeys)[number];

export const secretKeyParam = z.strictObject({ key: z.enum(secretKeys) });
export const secretValueBody = z.strictObject({ value: z.string().min(1).max(4096) });
