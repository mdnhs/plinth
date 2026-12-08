import { z } from "zod";
import type { AboutPageOptions, SitePageKey } from "@/server/db/schema";
import { sanitizeHref } from "@/shared/lib/rich-text/links";
import { richTextInputSchema } from "@/shared/lib/rich-text/schema";
import type { RichTextDoc } from "@/shared/lib/rich-text/types";
import { originalUploadKeySchema, processedImageKeySchema } from "@/shared/lib/upload-key";
import { wouldBePublic } from "../lib/visibility";

export type { AboutPageOptions, SitePageKey as PageKey } from "@/server/db/schema";

/** Every page key in the fixed admin order (PGS-001, PGS-031). */
export const PAGE_KEYS = [
  "about",
  "privacy",
  "terms",
  "not_found",
] as const satisfies readonly SitePageKey[];
/** The keys with a public URL, a body, visibility and SEO fields (PGS-021); `not_found` is the 404 copy only. */
export const CONTENT_PAGE_KEYS = ["about", "privacy", "terms"] as const;
export type ContentPageKey = (typeof CONTENT_PAGE_KEYS)[number];

export const pageKeySchema = z.enum(PAGE_KEYS);
export const contentPageKeySchema = z.enum(CONTENT_PAGE_KEYS);

export function isPageKey(value: unknown): value is SitePageKey {
  return pageKeySchema.safeParse(value).success;
}

export function isContentPageKey(value: unknown): value is ContentPageKey {
  return contentPageKeySchema.safeParse(value).success;
}

/** The public path of each content page (PGS-021, PGS-100). */
export const PAGE_PATHS: Record<ContentPageKey, string> = {
  about: "/about",
  privacy: "/privacy",
  terms: "/terms",
};

/** Field limits in code points (PGS-006, OD-208, OD-213, OD-216, OD-218). */
export const PAGES_LIMITS = {
  title: 80,
  intro: 240,
  metaTitle: 120,
  metaDescription: 320,
  /** The SEO meters warn past these; saving is not blocked (PGS-006, as the SEO Pages card). */
  metaTitleWarn: 60,
  metaDescriptionWarn: 160,
  wordmark: 40,
  copyrightHolder: 80,
  licenseLabel: 24,
  licenseUrl: 2048,
} as const;

/** The drawn 404 copy (`63:1069`), used while the `not_found` row or one of its fields is empty (OD-218). */
export const NOT_FOUND_DEFAULTS = {
  title: "This page wandered off.",
  message: "The link might be broken, or the page may have moved.",
} as const;

/** The About section switches before the first save (PGS-001): all on. */
export const ABOUT_OPTIONS_DEFAULTS: AboutPageOptions = {
  showExperience: true,
  showEducation: true,
  showStack: true,
};

/** The inline error of "Show on site" while the page would not be public (PGS-006). */
export const VISIBLE_WITHOUT_TEXT_MESSAGE: Record<ContentPageKey, string> = {
  about: "Add an intro or some text before showing this page.",
  privacy: "Add the policy text before showing this page.",
  terms: "Add the policy text before showing this page.",
};

export const codePointLength = (value: string): number => [...value].length;

/** Trimmed text of `min`..`max` code points (any script). */
function text(min: number, max: number, label: string) {
  const base = z
    .string()
    .trim()
    .refine((value) => codePointLength(value) <= max, `Keep ${label} under ${max} characters`);
  return min > 0 ? base.refine((value) => codePointLength(value) >= min, `Enter ${label}`) : base;
}

/** Null reads as an empty field, so a parsed value parses again to itself (the route and the service both parse). */
const nullAsEmpty = (value: unknown) => (value === null ? "" : value);

/** Optional text: an empty field (or null) is stored as null (the fallback applies). */
function optionalText(max: number, label: string) {
  return z
    .preprocess(nullAsEmpty, text(0, max, label))
    .transform((value) => (value === "" ? null : value));
}

/** Every image `src` in a rich text document (block images, at any depth). */
export function bodyImageKeys(doc: RichTextDoc | null | undefined): string[] {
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

/**
 * The page body (PGS-006, RTE-002): normalized through the shared rich text pipeline (unsupported nodes, marks and
 * unsafe links dropped, RTE-003), within the RTE caps, images only as processed upload variants (RTE-004); or null.
 */
const bodySchema = richTextInputSchema
  .refine(
    (doc) => bodyImageKeys(doc).every((src) => processedImageKeySchema.safeParse(src).success),
    "Images must be uploaded photos (processed WebP variants)",
  )
  .nullable();

const aboutOptionsSchema = z.strictObject({
  showExperience: z.boolean(),
  showEducation: z.boolean(),
  showStack: z.boolean(),
});

/** The int4 maximum: a larger version is a 400 at `version`, never a Postgres range error (500). */
const MAX_VERSION = 2_147_483_647;
/** A version that is 0 before the first save (PGS-004, PGS-005: `version: 0` creates the row). */
export const versionSchema = z.number().int().min(0).max(MAX_VERSION);

const contentFields = {
  title: text(1, PAGES_LIMITS.title, "the title"),
  intro: text(0, PAGES_LIMITS.intro, "the intro"),
  body: bodySchema,
  visible: z.boolean(),
  metaTitle: optionalText(PAGES_LIMITS.metaTitle, "the meta title"),
  metaDescription: optionalText(PAGES_LIMITS.metaDescription, "the meta description"),
  indexed: z.boolean(),
};

const notFoundFields = {
  title: text(0, PAGES_LIMITS.title, "the title"),
  intro: text(0, PAGES_LIMITS.intro, "the message"),
};

/** "Show on site" needs a page that would be public (PGS-006, PGS-008): the error sits at `visible`. */
function visibleNeedsText(key: ContentPageKey) {
  return (
    value: { visible: boolean; intro: string; body: RichTextDoc | null },
    ctx: z.RefinementCtx,
  ) => {
    if (value.visible && !wouldBePublic({ key, intro: value.intro, body: value.body })) {
      ctx.addIssue({
        code: "custom",
        path: ["visible"],
        message: VISIBLE_WITHOUT_TEXT_MESSAGE[key],
      });
    }
  };
}

const builders = {
  about: (extra: z.ZodRawShape = {}) =>
    z
      .strictObject({ ...contentFields, options: aboutOptionsSchema.optional(), ...extra })
      .superRefine(visibleNeedsText("about")),
  privacy: (extra: z.ZodRawShape = {}) =>
    z.strictObject({ ...contentFields, ...extra }).superRefine(visibleNeedsText("privacy")),
  terms: (extra: z.ZodRawShape = {}) =>
    z.strictObject({ ...contentFields, ...extra }).superRefine(visibleNeedsText("terms")),
  not_found: (extra: z.ZodRawShape = {}) => z.strictObject({ ...notFoundFields, ...extra }),
};

const aboutInputSchema = builders.about();
const notFoundInputSchema = builders.not_found();

/** A content page's fields (About also takes `options`). */
export type ContentPageInput = z.output<ReturnType<typeof builders.privacy>> & {
  options?: AboutPageOptions;
};
/** The 404 copy (PGS-006): empty fields fall back to the drawn copy. */
export type NotFoundPageInput = z.output<typeof notFoundInputSchema>;
export type PageInput = ContentPageInput | NotFoundPageInput;

/** The input schema of one page key (PGS-006): `options` only on `about`; `not_found` is `{ title, intro }`. */
export function pageInputSchema(key: SitePageKey): z.ZodType<PageInput> {
  if (key === "about") return aboutInputSchema as z.ZodType<PageInput>;
  if (key === "not_found") return notFoundInputSchema as z.ZodType<PageInput>;
  return builders[key]() as z.ZodType<PageInput>;
}

/** `PUT /api/admin/pages/:key` (PGS-004, PGS-020): the page's fields plus the version they were read at. */
export function pageSaveInputSchema(key: SitePageKey): z.ZodType<PageInput & { version: number }> {
  return builders[key]({ version: versionSchema }) as unknown as z.ZodType<
    PageInput & { version: number }
  >;
}

/** `PUT /api/admin/pages/:key/indexed` (PGS-101): the SEO card's "In Google" switch. */
export const pageIndexedInputSchema = z.strictObject({
  indexed: z.boolean(),
  version: versionSchema,
});

/**
 * The footer wordmark override (PGS-006, OD-214): at most two lines (one line break), each trimmed; empty = the
 * derived lines.
 */
const wordmarkSchema = z
  .preprocess(nullAsEmpty, z.string())
  .transform((value) =>
    value
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line !== "")
      .join("\n"),
  )
  .refine(
    (value) => codePointLength(value) <= PAGES_LIMITS.wordmark,
    `Keep the wordmark under ${PAGES_LIMITS.wordmark} characters`,
  )
  .refine((value) => value.split("\n").length <= 2, "Use at most two lines")
  .transform((value) => (value === "" ? null : value));

/**
 * The license link URL (PGS-006, OD-216): empty, an `https:` / `http:` URL or a site path (`/…`), by the RTE-003 rules
 * (no `mailto:`, no fragment, no protocol-relative URL).
 */
const licenseUrlSchema = z
  .preprocess(nullAsEmpty, z.string().trim())
  .refine(
    (value) => codePointLength(value) <= PAGES_LIMITS.licenseUrl,
    `Keep the URL under ${PAGES_LIMITS.licenseUrl} characters`,
  )
  .refine((value) => {
    if (value === "") return true;
    const href = sanitizeHref(value);
    return href !== null && (href.startsWith("/") || /^https?:/i.test(href));
  }, "Use a full URL starting with https:// or a path starting with /")
  .transform((value) => (value === "" ? null : value));

/** The footer card's fields (PGS-006, PGS-032). */
export const footerInputSchema = z.strictObject({
  wordmark: wordmarkSchema,
  copyrightHolder: optionalText(PAGES_LIMITS.copyrightHolder, "the copyright name"),
  licenseLabel: optionalText(PAGES_LIMITS.licenseLabel, "the license label"),
  licenseUrl: licenseUrlSchema,
});
export type FooterInput = z.input<typeof footerInputSchema>;
export type FooterValues = z.output<typeof footerInputSchema>;

/** `PUT /api/admin/pages/footer` (PGS-005): the footer fields plus the version they were read at. */
export const footerSaveInputSchema = footerInputSchema.extend({ version: versionSchema });

/** `POST /api/admin/pages/media/process` (PGS-007): an uploaded body image (RTE-004). */
export const pagesMediaProcessInputSchema = z.strictObject({
  kind: z.literal("photo"),
  key: originalUploadKeySchema.refine(
    (key) => /\.(?:jpg|png|webp)$/.test(key),
    "Upload a JPG, PNG or WebP image",
  ),
});
export type PagesMediaProcessInput = z.infer<typeof pagesMediaProcessInputSchema>;

/** The admin status of a page (PGS-031): public, switched off, or without the text it needs. */
export type AdminPageStatus = "published" | "hidden" | "empty";

/** One page as the admin reads it (PGS-020, PGS-031, PGS-033); a missing row reads as the defaults with version 0. */
export type AdminPage = {
  key: SitePageKey;
  /** Whether a row is stored (the SEO Pages card lists stored pages only, PGS-101). */
  exists: boolean;
  title: string;
  intro: string;
  body: RichTextDoc | null;
  visible: boolean;
  /** About only; null for the other keys. */
  options: AboutPageOptions | null;
  metaTitle: string | null;
  metaDescription: string | null;
  indexed: boolean;
  /** ISO time of the last content change (OD-213), or null. */
  contentUpdatedAt: string | null;
  version: number;
  public: boolean;
  status: AdminPageStatus;
  /** The public path, or null for the 404 copy. */
  path: string | null;
};

/** The footer as the admin edits it (PGS-032); version 0 before the first save. */
export type AdminFooter = {
  wordmark: string | null;
  copyrightHolder: string | null;
  licenseLabel: string | null;
  licenseUrl: string | null;
  version: number;
};

/** `GET /api/admin/pages` (PGS-020): the four pages, the footer and the derived placeholders. */
export type AdminPagesOverview = {
  pages: AdminPage[];
  footer: AdminFooter;
  placeholders: { fullName: string; siteTitle: string; wordmark: string[] };
  storageConfigured: boolean;
  mediaBaseUrl: string | null;
};

/**
 * One public page as the cached read returns it (PGS-002): no id, version or row timestamps. The body keeps its
 * upload keys with the media base URL, which `RichTextContent` needs (RTE-004, as the Projects read); the public API
 * payload resolves them to URLs and drops the base (`toPagePayload`).
 */
export type PublicPage = {
  key: ContentPageKey;
  title: string;
  intro: string;
  body: RichTextDoc | null;
  /** The plain text of the body (RTE-022), for SEO fallbacks. */
  bodyText: string;
  contentUpdatedAt: string | null;
  options: AboutPageOptions | null;
  seo: { metaTitle: string | null; metaDescription: string | null; indexed: boolean };
  mediaBaseUrl: string | null;
};

/** `GET /api/pages/:key` (PGS-021): the allow-listed public page, image sources as public URLs. */
export type PagePayload = Omit<PublicPage, "mediaBaseUrl" | "bodyText">;

/** The 404 copy (PGS-002, PGS-071). */
export type NotFoundCopy = { title: string; message: string };

export type FooterLink = { id: string; label: string; href: string };

/** The site footer (PGS-002, PGS-060..PGS-065): wordmark lines, section menu, copyright and legal links. */
export type FooterView = {
  wordmark: string[];
  links: FooterLink[];
  copyright: string;
  legal: FooterLink[];
};
