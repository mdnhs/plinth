import { z } from "zod";
import type { MediaVariant, TechStackScrollSpeed } from "@/server/db/schema";
import { LOGO_WIDTHS } from "@/shared/lib/r2-image-loader";
import { originalUploadKeySchema, uploadKeySchema } from "@/shared/lib/upload-key";

/** The Scroll speed options, in the order of the Display card select (TEC-010, OD-175). */
export const scrollSpeeds = [
  "slow",
  "medium",
  "fast",
] as const satisfies readonly TechStackScrollSpeed[];

/** Seconds per loop of the auto-scroll line (TEC-064, OD-175). */
export const SCROLL_SPEED_SECONDS = {
  slow: 40,
  medium: 25,
  fast: 15,
} as const satisfies Record<TechStackScrollSpeed, number>;

/** Field limits in code points (TEC-006, OD-177, OD-179, OD-180). */
export const TECH_STACK_LIMITS = {
  name: 40,
  groupName: 40,
  monogram: 3,
} as const;

/** Length in code points, so a Bengali, Arabic, CJK or emoji name is measured as typed (TEC-006). */
export const codePointLength = (value: string): number => [...value].length;

/** Trimmed text of `min`..`max` code points. */
function text(min: number, max: number, label: string) {
  const base = z
    .string()
    .trim()
    .refine((value) => codePointLength(value) <= max, `Keep ${label} under ${max} characters`);
  return min > 0 ? base.refine((value) => codePointLength(value) >= min, `Enter ${label}`) : base;
}

/** A processed logo: the `-w256` WebP variant `processTechStackMedia` returns (TEC-006, TEC-013). */
const LOGO_KEY = /-w256\.webp$/;
const logoKeySchema = uploadKeySchema.refine((key) => LOGO_KEY.test(key), "Upload the logo again");

/** The editable fields of a technology (TEC-006). Text is stored as typed (trimmed). */
export const technologyInputSchema = z.strictObject({
  name: text(1, TECH_STACK_LIMITS.name, "a name"),
  groupId: z.uuid("Choose a group"),
  monogram: text(0, TECH_STACK_LIMITS.monogram, "the initials"),
  logoKey: logoKeySchema.nullable(),
  visible: z.boolean(),
});

export type TechnologyInput = z.output<typeof technologyInputSchema>;

/** The editable fields of a group (TEC-006, TEC-007). */
export const groupInputSchema = z.strictObject({
  name: text(1, TECH_STACK_LIMITS.groupName, "a group name"),
});

export type GroupInput = z.output<typeof groupInputSchema>;

/** The display options of the public section (TEC-010, OD-175). */
export const displaySettingsSchema = z.strictObject({
  autoScroll: z.boolean(),
  showNames: z.boolean(),
  grayscaleUntilHover: z.boolean(),
  scrollSpeed: z.enum(scrollSpeeds, "Choose slow, medium or fast"),
});

export type DisplaySettings = z.output<typeof displaySettingsSchema>;

/** What a database without the settings row reads (TEC-001, OD-175): auto-scroll off, names on, grayscale off, slow. */
export const DISPLAY_DEFAULTS: DisplaySettings = {
  autoScroll: false,
  showNames: true,
  grayscaleUntilHover: false,
  scrollSpeed: "slow",
};

/** The int4 maximum: a larger version is a 400 at `version`, never a Postgres range error (500). */
const MAX_VERSION = 2_147_483_647;
const version = z.number().int().min(1).max(MAX_VERSION);
/** A version that is 0 before the first write (settings, group order). */
const versionFromZero = z.number().int().min(0).max(MAX_VERSION);

/** `PUT /api/admin/tech-stack/technologies/:id` (TEC-004): the fields plus the version they were read at. */
export const technologySaveInputSchema = z.strictObject({
  technology: technologyInputSchema,
  version,
});

/** `PUT /api/admin/tech-stack/groups/:id` (TEC-007): the new name plus the group version. */
export const groupSaveInputSchema = z.strictObject({
  group: groupInputSchema,
  version,
});

/** A delete body (TEC-005, TEC-007): the row's version. */
export const techStackVersionInputSchema = z.strictObject({ version });

/** `PUT /api/admin/tech-stack/settings` (TEC-010): the options plus the settings version (0 before the first save). */
export const displaySettingsSaveInputSchema = z.strictObject({
  settings: displaySettingsSchema,
  version: versionFromZero,
});

/**
 * Both order bodies (TEC-009): the ids plus the order version. Ids are uuids, so a malformed one answers 400 with
 * its path and never reaches Postgres. A missing, extra, foreign or repeated id is a mismatched id set, which the
 * service answers with 409 `order_mismatch` (TEC-009), so the schema does not refuse duplicates itself.
 */
export const techStackOrderInputSchema = z.strictObject({
  ids: z.array(z.uuid()).max(500),
  version: versionFromZero,
});

/**
 * The stored variants of a logo (TEC-013): the shared `-w128` and `-w256` squares (`LOGO_VARIANTS`). They follow
 * from the `-w256` key, so the client sends the key only and can never point a variant at another object.
 */
export function technologyLogoVariants(logoKey: string | null): MediaVariant[] {
  if (!logoKey) return [];
  const base = logoKey.replace(LOGO_KEY, "");
  return LOGO_WIDTHS.map((width) => ({ key: `${base}-w${width}.webp`, width, height: width }));
}

/** Raster uploads only (TEC-012): JPEG, PNG or WebP keys from the presign route; never SVG (rasterised first). */
export const techStackMediaProcessInputSchema = z.strictObject({
  kind: z.literal("logo"),
  key: originalUploadKeySchema.refine(
    (key) => /\.(?:jpg|png|webp)$/.test(key),
    "Upload a JPG, PNG or WebP image",
  ),
});

export type TechStackMediaProcessInput = z.infer<typeof techStackMediaProcessInputSchema>;

/** Public logo URLs (TEC-021): the `-w128` variant and the `-w256` one for 2x screens. */
export type TechnologyLogo = { url: string; url2x: string };

/** One visible technology as the public reads return it (TEC-002, TEC-021 allow-list). */
export type PublicTechnology = {
  name: string;
  /** The display monogram (TEC-011): the stored one, else derived from the name. */
  monogram: string;
  logo: TechnologyLogo | null;
};

/**
 * The visible stack as the public reads return it (TEC-002, TEC-021 allow-list): no database id, no `version`, no
 * `updatedAt`, no `position`, no upload key.
 */
export type PublicTechStack = {
  groups: { name: string; items: PublicTechnology[] }[];
  display: DisplaySettings;
};

/** One technology as the admin reads it (TEC-031, TEC-039). */
export type AdminTechnology = TechnologyInput & {
  id: string;
  version: number;
  position: number;
  logo: TechnologyLogo | null;
  /** ISO timestamp of the last save. */
  updatedAt: string;
};

/** One group as the admin reads it, with all its technologies (hidden ones included) in order (TEC-031). */
export type AdminGroup = {
  id: string;
  name: string;
  position: number;
  /** The group version: guards a rename and the order of its technologies (TEC-007, TEC-009). */
  version: number;
  technologies: AdminTechnology[];
};

export type AdminTechStack = {
  groups: AdminGroup[];
  settings: DisplaySettings;
  /** `tech_stack_settings.groups_version` (0 before the first group), sent back with a group reorder (TEC-009). */
  groupsVersion: number;
  /** `tech_stack_settings.version` (0 before the first settings save), sent back with a settings save (TEC-010). */
  settingsVersion: number;
  storageConfigured: boolean;
  storagePublicBaseUrl: string | null;
};

export type { TechStackScrollSpeed };
