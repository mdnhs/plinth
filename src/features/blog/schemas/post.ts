import { z } from "zod";
import type { BlogPostSnapshotRow, BlogPostStatus, MediaVariant } from "@/server/db/schema";
import { EMPTY_RICH_TEXT } from "@/shared/lib/rich-text/normalize";
import { richTextDocSchemaWithLimit } from "@/shared/lib/rich-text/schema";
import type { RichTextDoc } from "@/shared/lib/rich-text/types";
import { originalUploadKeySchema, processedImageKeySchema } from "@/shared/lib/upload-key";

/** Field limits (BLG-009, OD-194), in code points. */
export const BLOG_LIMITS = {
  title: 120,
  excerpt: 160,
  /** Characters of body text (above the 20,000 of other rich text fields, OD-194). */
  bodyChars: 50_000,
  tags: 5,
  tag: 30,
  coverAlt: 200,
  metaTitle: 60,
  metaDescription: 160,
  slug: 80,
  /** The advisory "At least 300 words" check (BLG-045). */
  adviseWords: 300,
} as const;

export const BLOG_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Code points, so a Bengali or emoji title counts as the owner sees it (BLG-009). */
export const codePointLength = (value: string): number => [...value].length;

/** The case-insensitive identity of a tag: NFC, Unicode lower case, trimmed (BLG-009). */
export const tagKey = (tag: string): string => tag.trim().normalize("NFC").toLowerCase();

export const postSlugSchema = z
  .string()
  .min(1, "Slug is required")
  .max(BLOG_LIMITS.slug, `Keep the slug under ${BLOG_LIMITS.slug} characters`)
  .regex(BLOG_SLUG_PATTERN, "Use lowercase letters, numbers and single hyphens")
  // `/blog/opengraph-image-<hash>` is the list page's share image route (Next file convention).
  .refine((slug) => !/^opengraph-image(?:-|$)/.test(slug), "This slug is reserved");

const variantSchema = z.strictObject({
  key: processedImageKeySchema,
  width: z.number().int().positive().max(4096),
  height: z.number().int().positive().max(4096),
});

/** Every image `src` in a rich text document (block images, at any depth). */
export function bodyImageSources(doc: RichTextDoc): string[] {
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

/** Trimmed text of at most `max` code points. */
const text = (max: number, label: string) =>
  z
    .string()
    .trim()
    .refine((value) => codePointLength(value) <= max, `Keep ${label} under ${max} characters`);

const tagSchema = z
  .string()
  .trim()
  .min(1, "A tag cannot be empty")
  .refine(
    (value) => codePointLength(value) <= BLOG_LIMITS.tag,
    `Keep tags under ${BLOG_LIMITS.tag} characters`,
  );

const bodySchema = richTextDocSchemaWithLimit(BLOG_LIMITS.bodyChars).refine(
  (doc) => bodyImageSources(doc).every((src) => processedImageKeySchema.safeParse(src).success),
  "Images in the post must be uploaded images (processed WebP variants)",
);

/** An ISO 8601 instant with an offset (`2026-12-12T09:00:00Z`), or null ("When I click Publish"). */
const instantSchema = z.iso.datetime({ offset: true });

/**
 * A post as saved in a draft (BLG-004, BLG-009): every limit applies, but title, excerpt and body may still be
 * empty. Tags are unique by their NFC lower-case key and stored as typed.
 */
export const postDraftSchema = z
  .strictObject({
    title: text(BLOG_LIMITS.title, "the title"),
    excerpt: text(BLOG_LIMITS.excerpt, "the excerpt"),
    body: bodySchema,
    tags: z.array(tagSchema).max(BLOG_LIMITS.tags, `Add at most ${BLOG_LIMITS.tags} tags`),
    coverKey: processedImageKeySchema.nullable(),
    coverVariants: z.array(variantSchema).max(4),
    coverAlt: text(BLOG_LIMITS.coverAlt, "the alt text"),
    pinned: z.boolean(),
    showOnHomepage: z.boolean(),
    metaTitle: text(BLOG_LIMITS.metaTitle, "the meta title"),
    metaDescription: text(BLOG_LIMITS.metaDescription, "the meta description"),
    ogImageKey: processedImageKeySchema.nullable(),
    slug: postSlugSchema,
    publishDate: instantSchema.nullable(),
  })
  .superRefine((value, ctx) => {
    const seen = new Set<string>();
    value.tags.forEach((tag, index) => {
      const key = tagKey(tag);
      if (seen.has(key)) {
        ctx.addIssue({
          code: "custom",
          path: ["tags", index],
          message: "This tag is already added",
        });
      }
      seen.add(key);
    });
  });

export type PostDraftInput = z.output<typeof postDraftSchema>;

export type PublishCheckId = "title" | "words" | "excerpt" | "cover";

/** One row of "Before publishing" (BLG-045): only blocking checks stop Publish and Schedule. */
export type PublishCheck = {
  id: PublishCheckId;
  label: string;
  met: boolean;
  blocking: boolean;
  /** The field a failing blocking check points at. */
  path: string;
};

/**
 * The "Before publishing" checks of a draft (BLG-009, BLG-045, OD-194), in the drawn order: title, at least 300
 * words (advisory), excerpt, cover image (advisory). Blocking: title, excerpt and a body with words.
 */
export function publishChecks(
  draft: Pick<BlogPostSnapshotRow, "title" | "excerpt" | "coverKey">,
  wordCount: number,
): PublishCheck[] {
  return [
    { id: "title", label: "Title", met: draft.title.trim() !== "", blocking: true, path: "title" },
    {
      id: "words",
      label: `At least ${BLOG_LIMITS.adviseWords} words`,
      met: wordCount >= BLOG_LIMITS.adviseWords,
      blocking: false,
      path: "body",
    },
    {
      id: "excerpt",
      label: "Excerpt",
      met: draft.excerpt.trim() !== "",
      blocking: true,
      path: "excerpt",
    },
    {
      id: "cover",
      label: "Cover image (optional)",
      met: draft.coverKey !== null,
      blocking: false,
      path: "coverKey",
    },
  ];
}

/**
 * The blocking problems of a publish or schedule (BLG-005, BLG-006, BLG-009) as field issues: a missing title or
 * excerpt, and an empty body.
 */
export function blockingIssues(
  draft: Pick<BlogPostSnapshotRow, "title" | "excerpt" | "coverKey">,
  wordCount: number,
): { path: (string | number)[]; message: string }[] {
  const issues: { path: (string | number)[]; message: string }[] = [];
  for (const check of publishChecks(draft, wordCount)) {
    if (check.blocking && !check.met) {
      issues.push({ path: [check.path], message: `${check.label} is required` });
    }
  }
  if (wordCount === 0) issues.push({ path: ["body"], message: "Write the post before publishing" });
  return issues;
}

/** `{ version }` of the version-checked actions (BLG-007). */
export const postVersionInputSchema = z.strictObject({ version: z.number().int().min(1) });

/**
 * `PUT /api/admin/blog/:id/draft` (BLG-004). `timeZone` is the owner's browser zone: stored as the site time zone
 * while none is stored (OD-189). Only its length is checked here: an unknown zone is ignored when stored, so it never
 * fails an autosave.
 */
export const postDraftInputSchema = z.strictObject({
  version: z.number().int().min(1),
  post: postDraftSchema,
  timeZone: z.string().max(64).optional(),
});

/** `GET /api/admin/blog` query (BLG-020, BLG-030..BLG-032). */
export const adminListQuerySchema = z.object({
  tab: z.enum(["all", "published", "scheduled", "drafts"]).optional(),
  q: z.string().max(200).optional(),
  cursor: z.string().max(100).optional(),
});

/** `POST /api/admin/blog/:id/schedule` (BLG-006): the bounds of `at` are checked against the clock in the service. */
export const postScheduleInputSchema = z.strictObject({
  version: z.number().int().min(1),
  at: instantSchema,
});

/** Raster uploads only (BLG-013): JPEG, PNG or WebP keys from the presign route; never SVG or PDF. */
const rasterUploadKey = originalUploadKeySchema.refine(
  (key) => /\.(?:jpg|png|webp)$/.test(key),
  "Upload a JPG, PNG or WebP image",
);

/** `POST /api/admin/blog/media/process` (BLG-013). */
export const postMediaProcessInputSchema = z.strictObject({
  kind: z.enum(["cover", "inline", "og"]),
  key: rasterUploadKey,
});

export type PostMediaProcessInput = z.infer<typeof postMediaProcessInputSchema>;

/** The neutral start of a new post (BLG-003): nothing invented, Show on homepage on. */
export function emptyPostSnapshot(slug = ""): BlogPostSnapshotRow {
  return {
    slug,
    title: "",
    excerpt: "",
    body: structuredClone(EMPTY_RICH_TEXT),
    coverKey: null,
    coverVariants: [],
    coverAlt: "",
    tags: [],
    pinned: false,
    showOnHomepage: true,
    metaTitle: "",
    metaDescription: "",
    ogImageKey: null,
    publishDate: null,
  };
}

/** A media variant with its public URL; keys stay server-side. */
export type PublicMediaVariant = { url: string; width: number; height: number };

export type PublicCover = { url: string; variants: PublicMediaVariant[] };

/**
 * One public post in a list (BLG-002, BLG-021 allow-list): published values only, media as public URLs. No id,
 * version, status, draft, updatedAt, scheduledAt or upload key.
 */
export type PublicPostListItem = {
  slug: string;
  title: string;
  excerpt: string;
  /** ISO instant: the date shown on the site. */
  publishedAt: string;
  readingMinutes: number;
  tags: string[];
  cover: PublicCover | null;
  pinned: boolean;
  showOnHomepage: boolean;
};

/** One public post with its page content (BLG-002, BLG-021 allow-list); image sources are public URLs. */
export type PublicPost = PublicPostListItem & {
  body: RichTextDoc;
  coverAlt: string;
  metaTitle: string;
  metaDescription: string;
  ogImage: string | null;
};

/**
 * A list entry as the cached read returns it (server side): the allow-listed item plus what the sitemap and the
 * JSON-LD need (`updatedAt` of the published version, `wordCount`). The public API strips these (BLG-021).
 */
export type PublicPostEntry = PublicPostListItem & { updatedAt: string; wordCount: number };

/**
 * One post as the cached detail read returns it (server side): the body keeps its upload keys for the server
 * renderer with `mediaBaseUrl` (RTE-004); `toPublicPost` resolves them for the API.
 */
export type PublicPostDetail = PublicPostEntry & {
  body: RichTextDoc;
  coverAlt: string;
  metaTitle: string;
  metaDescription: string;
  ogImage: string | null;
  mediaBaseUrl: string | null;
};

export type AdminTab = "all" | "published" | "scheduled" | "drafts";

/** One row of the admin list (BLG-031): display values from the draft when there is one. */
export type AdminPostListItem = {
  id: string;
  /** The live slug column. */
  slug: string;
  status: BlogPostStatus;
  title: string;
  excerpt: string;
  tags: string[];
  /** The committed pin (the public one). */
  pinned: boolean;
  wordCount: number;
  readingMinutes: number;
  publishedAt: Date | null;
  scheduledAt: Date | null;
  draftUpdatedAt: Date | null;
  updatedAt: Date;
  hasDraft: boolean;
  /** True once the post was public (BLG-031: "Continue writing" only for never-published drafts). */
  everPublished: boolean;
  version: number;
};

export type AdminPostCounts = Record<AdminTab, number>;

export type AdminPostList = {
  items: AdminPostListItem[];
  counts: AdminPostCounts;
  /** Rows left after this page in the tab and search (BLG-032). */
  remaining: number;
  nextCursor: string | null;
};

/** The admin edit state of one post (the editor). */
export type AdminPost = {
  id: string;
  status: BlogPostStatus;
  /** The editor's values: the draft when there is one, else the committed columns. */
  editing: BlogPostSnapshotRow;
  /** The committed columns (the public content when public). */
  published: BlogPostSnapshotRow;
  hasDraft: boolean;
  /** Words of the editing body (BLG-011). */
  wordCount: number;
  version: number;
  publishedAt: Date | null;
  scheduledAt: Date | null;
  firstPublishedAt: Date | null;
  draftUpdatedAt: Date | null;
  updatedAt: Date;
  /** The other post holding the pin, for "Replaces “<title>” as the pinned post." (BLG-039). */
  pinnedOther: { id: string; title: string } | null;
  storagePublicBaseUrl: string | null;
  storageConfigured: boolean;
};

export type { MediaVariant };
