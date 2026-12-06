import { z } from "zod";
import type {
  ExperienceEmploymentType,
  ExperienceMediaVariant,
  ExperienceSnapshotRow,
} from "@/server/db/schema";
import { EMPTY_RICH_TEXT } from "@/shared/lib/rich-text/normalize";
import { richTextDocSchema } from "@/shared/lib/rich-text/schema";
import type { RichTextDoc } from "@/shared/lib/rich-text/types";
import { originalUploadKeySchema, processedImageKeySchema } from "@/shared/lib/upload-key";

/** Fixed employment types (OD-97); stored only, not shown publicly. */
export const employmentTypes = [
  "full-time",
  "part-time",
  "contract",
  "freelance",
  "internship",
] as const satisfies readonly ExperienceEmploymentType[];

/** Field limits (EXP-006, OD-113). */
export const EXPERIENCE_LIMITS = {
  role: 80,
  company: 80,
  location: 80,
  summary: 180,
  skills: 10,
  skill: 40,
  gallery: 20,
  caption: 120,
  metaTitle: 60,
  metaDescription: 160,
  slug: 80,
} as const;

export const EXPERIENCE_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const experienceSlugSchema = z
  .string()
  .min(1, "Slug is required")
  .max(EXPERIENCE_LIMITS.slug, `Keep the slug under ${EXPERIENCE_LIMITS.slug} characters`)
  .regex(EXPERIENCE_SLUG_PATTERN, "Use lowercase letters, numbers and single hyphens")
  // `/experience/opengraph-image-<hash>` is the list page's share image route (Next file convention).
  .refine((slug) => !/^opengraph-image(?:-|$)/.test(slug), "This slug is reserved");

const monthSchema = z.string().regex(/^\d{4}-(?:0[1-9]|1[0-2])$/, "Use a month like 2024-03");

const variantSchema = z.strictObject({
  key: processedImageKeySchema,
  width: z.number().int().positive().max(4096),
  height: z.number().int().positive().max(4096),
});

const galleryItemSchema = z.strictObject({
  id: z
    .string()
    .min(1)
    .max(64)
    .regex(/^[A-Za-z0-9_-]+$/, "Invalid photo id"),
  key: processedImageKeySchema,
  variants: z.array(variantSchema).max(6),
  width: z.number().int().positive().max(20_000),
  height: z.number().int().positive().max(20_000),
  caption: z
    .string()
    .trim()
    .max(EXPERIENCE_LIMITS.caption, `Keep captions under ${EXPERIENCE_LIMITS.caption} characters`),
});

/** Every image `src` in a rich text document (block images, at any depth). */
function detailsImageKeys(doc: RichTextDoc): string[] {
  const keys: string[] = [];
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    const record = node as { type?: unknown; attrs?: { src?: unknown }; content?: unknown };
    if (record.type === "image" && typeof record.attrs?.src === "string")
      keys.push(record.attrs.src);
    if (Array.isArray(record.content)) for (const child of record.content) walk(child);
  };
  walk(doc);
  return keys;
}

const text = (max: number, label: string) =>
  z.string().trim().max(max, `Keep ${label} under ${max} characters`);

const editableFields = {
  slug: experienceSlugSchema,
  role: text(EXPERIENCE_LIMITS.role, "the role"),
  company: text(EXPERIENCE_LIMITS.company, "the company"),
  location: text(EXPERIENCE_LIMITS.location, "the location"),
  employmentType: z.enum(employmentTypes),
  startMonth: monthSchema.nullable(),
  endMonth: monthSchema.nullable(),
  isCurrent: z.boolean(),
  logoKey: processedImageKeySchema.nullable(),
  logoVariants: z.array(variantSchema).max(4),
  summary: text(EXPERIENCE_LIMITS.summary, "the summary"),
  details: richTextDocSchema.refine(
    (doc) => detailsImageKeys(doc).every((src) => processedImageKeySchema.safeParse(src).success),
    "Images in details must be uploaded photos (processed WebP variants)",
  ),
  skills: z
    .array(
      z
        .string()
        .trim()
        .min(1, "A skill cannot be empty")
        .max(EXPERIENCE_LIMITS.skill, `Keep skills under ${EXPERIENCE_LIMITS.skill} characters`),
    )
    .max(EXPERIENCE_LIMITS.skills, `Add at most ${EXPERIENCE_LIMITS.skills} skills`),
  gallery: z
    .array(galleryItemSchema)
    .max(EXPERIENCE_LIMITS.gallery, `Add at most ${EXPERIENCE_LIMITS.gallery} photos`),
  metaTitle: text(EXPERIENCE_LIMITS.metaTitle, "the meta title"),
  metaDescription: text(EXPERIENCE_LIMITS.metaDescription, "the meta description"),
  ogImageKey: processedImageKeySchema.nullable(),
  showOnHomepage: z.boolean(),
  showDetailsLink: z.boolean(),
};

type EditableShape = {
  startMonth: string | null;
  endMonth: string | null;
  isCurrent: boolean;
  skills: string[];
  gallery: { id: string }[];
};

/** Cross-field rules shared by drafts and publishing (EXP-006). */
function crossFieldChecks(value: EditableShape, ctx: z.RefinementCtx): void {
  if (!value.isCurrent && value.startMonth && value.endMonth && value.endMonth < value.startMonth) {
    ctx.addIssue({
      code: "custom",
      path: ["endMonth"],
      message: "End date must be after the start date",
    });
  }
  const seen = new Set<string>();
  value.skills.forEach((skill, index) => {
    const folded = skill.toLowerCase();
    if (seen.has(folded)) {
      ctx.addIssue({
        code: "custom",
        path: ["skills", index],
        message: "This skill is already added",
      });
    }
    seen.add(folded);
  });
  const ids = new Set<string>();
  value.gallery.forEach((item, index) => {
    if (ids.has(item.id)) {
      ctx.addIssue({
        code: "custom",
        path: ["gallery", index, "id"],
        message: "Duplicate photo id",
      });
    }
    ids.add(item.id);
  });
}

/** `isCurrent` forces `endMonth = null` (EXP-006). */
function normalizeCurrent<T extends { isCurrent: boolean; endMonth: string | null }>(value: T): T {
  return value.isCurrent ? { ...value, endMonth: null } : value;
}

/** A role as saved in a draft (EXP-003, EXP-006): every limit applies, but fields may still be empty. */
export const experienceEditableSchema = z
  .strictObject(editableFields)
  .superRefine(crossFieldChecks)
  .transform(normalizeCurrent);

export type ExperienceEditable = z.output<typeof experienceEditableSchema>;

/** The first save of a new role (EXP-003): the slug may be omitted and is then generated from the company. */
export const experienceCreateSchema = z
  .strictObject({ ...editableFields, slug: experienceSlugSchema.optional() })
  .superRefine(crossFieldChecks)
  .transform(normalizeCurrent);

export type ExperienceCreateInput = z.output<typeof experienceCreateSchema>;

/** Publishing adds the blocking checks of OD-101 (EXP-004). */
export const experiencePublishableSchema = experienceEditableSchema.superRefine((value, ctx) => {
  if (!value.role) ctx.addIssue({ code: "custom", path: ["role"], message: "Role is required" });
  if (!value.company)
    ctx.addIssue({ code: "custom", path: ["company"], message: "Company is required" });
  if (!value.startMonth) {
    ctx.addIssue({ code: "custom", path: ["startMonth"], message: "Start date is required" });
  }
  if (!value.isCurrent && !value.endMonth) {
    ctx.addIssue({
      code: "custom",
      path: ["endMonth"],
      message: "Add an end date or turn on “I currently work here”",
    });
  }
  if (!value.summary)
    ctx.addIssue({ code: "custom", path: ["summary"], message: "Summary is required" });
});

export const experienceDraftInputSchema = z.strictObject({
  version: z.number().int().min(1),
  experience: experienceEditableSchema,
});

export const experiencePublishInputSchema = z.strictObject({
  version: z.number().int().min(1),
  experience: experiencePublishableSchema,
});

export const experienceVersionInputSchema = z.strictObject({
  version: z.number().int().min(1),
});

/** `PUT /api/admin/experience/order` (EXP-008): every role id once, plus `experience_order.version`. */
export const experienceOrderInputSchema = z.strictObject({
  ids: z
    .array(z.uuid())
    .max(500)
    .refine((ids) => new Set(ids).size === ids.length, "Each role appears once"),
  version: z.number().int().min(0),
});

const rasterUploadKey = originalUploadKeySchema.refine(
  (key) => !key.endsWith(".pdf"),
  "Upload a JPG, PNG or WebP image",
);

/**
 * `POST /api/admin/experience/media/process` (EXP-010): raster uploads only. An SVG logo arrives as the PNG the admin
 * browser rasterised (OD-94); the server never receives SVG.
 */
export const experienceMediaProcessInputSchema = z.strictObject({
  kind: z.enum(["photo", "logo", "og"]),
  key: rasterUploadKey,
});

export type ExperienceMediaProcessInput = z.infer<typeof experienceMediaProcessInputSchema>;

/** The neutral start of a new role: nothing invented, the switches on (EXP-003). */
export function emptyExperienceEditable(): ExperienceSnapshotRow {
  return {
    slug: "",
    role: "",
    company: "",
    location: "",
    employmentType: "full-time",
    startMonth: null,
    endMonth: null,
    isCurrent: false,
    logoKey: null,
    logoVariants: [],
    summary: "",
    details: structuredClone(EMPTY_RICH_TEXT),
    skills: [],
    gallery: [],
    metaTitle: "",
    metaDescription: "",
    ogImageKey: null,
    showOnHomepage: true,
    showDetailsLink: true,
  };
}

/** A media variant with its public URL (EXP-002); keys stay server-side. */
export type PublicMediaVariant = { url: string; width: number; height: number };

/** One published role as public pages read it (EXP-002): published columns only, never draft values. */
export type PublicExperience = {
  id: string;
  slug: string;
  role: string;
  company: string;
  location: string;
  employmentType: ExperienceEmploymentType;
  startMonth: string;
  endMonth: string | null;
  isCurrent: boolean;
  logo: { url: string; variants: PublicMediaVariant[] } | null;
  summary: string;
  details: RichTextDoc;
  detailsText: string;
  skills: string[];
  gallery: {
    id: string;
    url: string;
    variants: PublicMediaVariant[];
    width: number;
    height: number;
    caption: string;
  }[];
  metaTitle: string;
  metaDescription: string;
  ogImageUrl: string | null;
  showOnHomepage: boolean;
  showDetailsLink: boolean;
  /** Base URL rich text images resolve against (the R2 public URL), or null when storage has none. */
  mediaBaseUrl: string | null;
  publishedAt: string;
  updatedAt: string;
};

export type ExperienceStatus = "draft" | "published";

/** One row of the admin list (EXP-030): display values from the draft when there is one. */
export type AdminExperienceListItem = {
  id: string;
  slug: string;
  status: ExperienceStatus;
  position: number;
  role: string;
  company: string;
  location: string;
  startMonth: string | null;
  endMonth: string | null;
  isCurrent: boolean;
  logoKey: string | null;
  logoVariants: ExperienceMediaVariant[];
  hasDraft: boolean;
  /** The published detail page switch: View on site is disabled when it is off (EXP-031, OD-110). */
  showDetailsLink: boolean;
  version: number;
  publishedAt: Date | null;
  draftUpdatedAt: Date | null;
  updatedAt: Date;
};

export type AdminExperienceList = {
  items: AdminExperienceListItem[];
  orderVersion: number;
  storagePublicBaseUrl: string | null;
  storageConfigured: boolean;
};

/** The admin edit state of one role (EXP-034). */
export type AdminExperience = {
  id: string;
  status: ExperienceStatus;
  /** The editor's values: the draft when there is one, else the committed columns. */
  editing: ExperienceSnapshotRow;
  /** The committed columns (the live content when published). */
  published: ExperienceSnapshotRow;
  hasDraft: boolean;
  version: number;
  position: number;
  publishedAt: Date | null;
  draftUpdatedAt: Date | null;
  updatedAt: Date;
  storagePublicBaseUrl: string | null;
  storageConfigured: boolean;
};
