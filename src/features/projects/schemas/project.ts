import { z } from "zod";
import type { MediaVariant, ProjectSnapshotRow } from "@/server/db/schema";
import { findProjectPattern } from "@/shared/lib/project-patterns";
import { EMPTY_RICH_TEXT } from "@/shared/lib/rich-text/normalize";
import { richTextDocSchema } from "@/shared/lib/rich-text/schema";
import type { RichTextDoc } from "@/shared/lib/rich-text/types";
import { originalUploadKeySchema, processedImageKeySchema } from "@/shared/lib/upload-key";

/** Field limits (PRJ-006, OD-145). */
export const PROJECT_LIMITS = {
  name: 60,
  role: 60,
  category: 30,
  summary: 180,
  impact: 60,
  url: 200,
  stack: 10,
  stackItem: 40,
  gallery: 20,
  caption: 120,
  metaTitle: 60,
  metaDescription: 160,
  slug: 80,
  minYear: 1990,
} as const;

/** The latest accepted year: next year, read when a value is validated (PRJ-006). */
export function maxProjectYear(now: Date = new Date()): number {
  return now.getUTCFullYear() + 1;
}

export const PROJECT_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const projectSlugSchema = z
  .string()
  .min(1, "Slug is required")
  .max(PROJECT_LIMITS.slug, `Keep the slug under ${PROJECT_LIMITS.slug} characters`)
  .regex(PROJECT_SLUG_PATTERN, "Use lowercase letters, numbers and single hyphens")
  // `/projects/opengraph-image-<hash>` is the list page's share image route (Next file convention).
  .refine((slug) => !/^opengraph-image(?:-|$)/.test(slug), "This slug is reserved");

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
    .max(PROJECT_LIMITS.caption, `Keep captions under ${PROJECT_LIMITS.caption} characters`),
});

/** Every image `src` in a rich text document (block images, at any depth). */
export function detailsImageKeys(doc: RichTextDoc): string[] {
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

/** An absolute `http:` / `https:` URL up to 200 characters, or null; an empty field is null (PRJ-006). */
const urlSchema = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? null : value),
  z
    .string()
    .trim()
    .max(PROJECT_LIMITS.url, `Keep the URL under ${PROJECT_LIMITS.url} characters`)
    .refine((value) => {
      try {
        const url = new URL(value);
        return (url.protocol === "https:" || url.protocol === "http:") && Boolean(url.hostname);
      } catch {
        return false;
      }
    }, "Use a full URL starting with https://")
    .nullable(),
);

const yearSchema = z
  .number()
  .int("Use a 4-digit year")
  .min(PROJECT_LIMITS.minYear, `Use a year from ${PROJECT_LIMITS.minYear}`)
  .refine((year) => year <= maxProjectYear(), "Use a year no later than next year")
  .nullable();

const editableFields = {
  slug: projectSlugSchema,
  name: text(PROJECT_LIMITS.name, "the name"),
  role: text(PROJECT_LIMITS.role, "the role"),
  category: text(PROJECT_LIMITS.category, "the type"),
  year: yearSchema,
  liveUrl: urlSchema,
  repoUrl: urlSchema,
  featured: z.boolean(),
  coverKey: processedImageKeySchema.nullable(),
  coverVariants: z.array(variantSchema).max(4),
  coverPattern: z
    .string()
    .refine((slug) => findProjectPattern(slug) !== null, "Choose a valid pattern")
    .nullable()
    .default(null),
  summary: text(PROJECT_LIMITS.summary, "the summary"),
  impact: text(PROJECT_LIMITS.impact, "the impact line"),
  details: richTextDocSchema.refine(
    (doc) => detailsImageKeys(doc).every((src) => processedImageKeySchema.safeParse(src).success),
    "Images in details must be uploaded photos (processed WebP variants)",
  ),
  stack: z
    .array(
      z
        .string()
        .trim()
        .min(1, "A stack item cannot be empty")
        .max(
          PROJECT_LIMITS.stackItem,
          `Keep stack items under ${PROJECT_LIMITS.stackItem} characters`,
        ),
    )
    .max(PROJECT_LIMITS.stack, `Add at most ${PROJECT_LIMITS.stack} stack items`),
  gallery: z
    .array(galleryItemSchema)
    .max(PROJECT_LIMITS.gallery, `Add at most ${PROJECT_LIMITS.gallery} photos`),
  metaTitle: text(PROJECT_LIMITS.metaTitle, "the meta title"),
  metaDescription: text(PROJECT_LIMITS.metaDescription, "the meta description"),
  ogImageKey: processedImageKeySchema.nullable(),
  showOnHomepage: z.boolean(),
  showCaseStudy: z.boolean(),
};

/** Cross-field rules shared by drafts and publishing (PRJ-006). */
function crossFieldChecks(
  value: { stack: string[]; gallery: { id: string }[] },
  ctx: z.RefinementCtx,
): void {
  const seen = new Set<string>();
  value.stack.forEach((item, index) => {
    const folded = item.toLowerCase();
    if (seen.has(folded)) {
      ctx.addIssue({
        code: "custom",
        path: ["stack", index],
        message: "This stack item is already added",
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

/** A project as saved in a draft (PRJ-003, PRJ-006): every limit applies, but fields may still be empty. */
export const projectEditableSchema = z.strictObject(editableFields).superRefine(crossFieldChecks);

export type ProjectEditable = z.output<typeof projectEditableSchema>;

/** The first save of a new project (PRJ-003): the slug may be omitted and is then generated from the name. */
export const projectCreateSchema = z
  .strictObject({ ...editableFields, slug: projectSlugSchema.optional() })
  .superRefine(crossFieldChecks);

export type ProjectCreateInput = z.output<typeof projectCreateSchema>;

/** The blocking checks of a publish (PRJ-004, OD-145): name, role, year, summary and cover image. */
export function projectBlockingIssues(
  value: Pick<ProjectSnapshotRow, "name" | "role" | "year" | "summary" | "coverKey">,
): { path: string; message: string }[] {
  const issues: { path: string; message: string }[] = [];
  if (!value.name.trim()) issues.push({ path: "name", message: "Project name is required" });
  if (!value.role.trim()) issues.push({ path: "role", message: "Your role is required" });
  if (value.year === null) issues.push({ path: "year", message: "Year is required" });
  if (!value.summary.trim()) issues.push({ path: "summary", message: "Summary is required" });
  if (!value.coverKey) issues.push({ path: "coverKey", message: "Add a cover image" });
  return issues;
}

/** Publishing adds the blocking checks (PRJ-004). */
export const projectPublishableSchema = projectEditableSchema.superRefine((value, ctx) => {
  for (const issue of projectBlockingIssues(value)) {
    ctx.addIssue({ code: "custom", path: [issue.path], message: issue.message });
  }
});

export const projectDraftInputSchema = z.strictObject({
  version: z.number().int().min(1),
  project: projectEditableSchema,
});

export const projectPublishInputSchema = z.strictObject({
  version: z.number().int().min(1),
  project: projectPublishableSchema,
});

export const projectVersionInputSchema = z.strictObject({
  version: z.number().int().min(1),
});

/** `PUT /api/admin/projects/order` (PRJ-009): every project id once, plus `project_order.version`. */
export const projectOrderInputSchema = z.strictObject({
  ids: z
    .array(z.uuid())
    .max(500)
    .refine((ids) => new Set(ids).size === ids.length, "Each project appears once"),
  version: z.number().int().min(0),
});

export const projectBulkActions = ["publish", "unpublish", "delete"] as const;
export type ProjectBulkAction = (typeof projectBulkActions)[number];

/** `POST /api/admin/projects/bulk` (PRJ-023): 1..100 items, each with its version. */
export const projectBulkInputSchema = z.strictObject({
  action: z.enum(projectBulkActions),
  items: z
    .array(z.strictObject({ id: z.uuid(), version: z.number().int().min(1) }))
    .min(1)
    .max(100)
    .refine(
      (items) => new Set(items.map((i) => i.id)).size === items.length,
      "Each project appears once",
    ),
});

/** Raster uploads only (PRJ-010): JPEG, PNG or WebP keys from the presign route; never a PDF (or SVG). */
const rasterUploadKey = originalUploadKeySchema.refine(
  (key) => /\.(?:jpg|png|webp)$/.test(key),
  "Upload a JPG, PNG or WebP image",
);

/** `POST /api/admin/projects/media/process` (PRJ-010). */
export const projectMediaProcessInputSchema = z.strictObject({
  kind: z.enum(["cover", "photo", "og"]),
  key: rasterUploadKey,
});

export type ProjectMediaProcessInput = z.infer<typeof projectMediaProcessInputSchema>;

/** The neutral start of a new project: nothing invented, the visibility switches on (PRJ-003). */
export function emptyProjectEditable(): ProjectSnapshotRow {
  return {
    slug: "",
    name: "",
    role: "",
    category: "",
    year: null,
    liveUrl: null,
    repoUrl: null,
    featured: false,
    coverKey: null,
    coverVariants: [],
    coverPattern: null,
    summary: "",
    impact: "",
    details: structuredClone(EMPTY_RICH_TEXT),
    stack: [],
    gallery: [],
    metaTitle: "",
    metaDescription: "",
    ogImageKey: null,
    showOnHomepage: true,
    showCaseStudy: true,
  };
}

/** A media variant with its public URL (PRJ-002); keys stay server-side. */
export type PublicMediaVariant = { url: string; width: number; height: number };

/** One published project as public pages read it (PRJ-002): published columns only, never draft values. */
export type PublicProject = {
  id: string;
  slug: string;
  name: string;
  role: string;
  category: string;
  year: number;
  liveUrl: string | null;
  repoUrl: string | null;
  featured: boolean;
  cover: { url: string; variants: PublicMediaVariant[] } | null;
  coverPattern: string | null;
  summary: string;
  impact: string;
  details: RichTextDoc;
  detailsText: string;
  stack: string[];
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
  showCaseStudy: boolean;
  /** Base URL rich text images resolve against (the R2 public URL), or null when storage has none. */
  mediaBaseUrl: string | null;
  publishedAt: string;
  updatedAt: string;
};

export type ProjectStatus = "draft" | "published";

/** One row of the admin list (PRJ-030): display values from the draft when there is one. */
export type AdminProjectListItem = {
  id: string;
  slug: string;
  status: ProjectStatus;
  position: number;
  /** The editor's values (the draft when there is one, else the committed columns). */
  editing: ProjectSnapshotRow;
  /**
   * The committed columns the public site reads (live when `status` is published): the "On homepage" badge and
   * View on site follow these, never the draft (PRJ-030, PRJ-032).
   */
  published: Pick<ProjectSnapshotRow, "slug" | "featured" | "showOnHomepage" | "showCaseStudy">;
  hasDraft: boolean;
  version: number;
  publishedAt: Date | null;
  draftUpdatedAt: Date | null;
  updatedAt: Date;
};

export type AdminProjectList = {
  items: AdminProjectListItem[];
  orderVersion: number;
  storagePublicBaseUrl: string | null;
  storageConfigured: boolean;
};

/** The admin edit state of one project (the editor). */
export type AdminProject = {
  id: string;
  status: ProjectStatus;
  /** The editor's values: the draft when there is one, else the committed columns. */
  editing: ProjectSnapshotRow;
  /** The committed columns (the live content when published). */
  published: ProjectSnapshotRow;
  hasDraft: boolean;
  version: number;
  position: number;
  publishedAt: Date | null;
  draftUpdatedAt: Date | null;
  updatedAt: Date;
  storagePublicBaseUrl: string | null;
  storageConfigured: boolean;
};

export type { MediaVariant };
