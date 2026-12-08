import { z } from "zod";
import { richTextInputSchema } from "@/shared/lib/rich-text/schema";
import type { RichTextDoc } from "@/shared/lib/rich-text/types";
import type { SocialPlatform } from "@/server/db/schema";
import { codePoints, MESSAGE_LIMITS } from "./messages";

/** The retention choices (MSG-008, OD-247); null keeps Done messages. */
export const retentionDayChoices = [30, 90, 180, 365, 730] as const;
export type RetentionDays = (typeof retentionDayChoices)[number];

/** Field limits of the contact settings (MSG-008, OD-241), in code points. */
export const CONTACT_SETTINGS_LIMITS = {
  replyTimeLabel: 60,
  bookCallLabel: 40,
  bookCallUrl: 500,
  topics: 12,
  topic: MESSAGE_LIMITS.topic,
  quickReplies: 5,
  quickReply: 300,
  pageTitle: 80,
  pageIntro: 240,
  pageMetaTitle: 60,
  pageMetaDescription: 160,
} as const;

/** Every stored contact setting (the admin view, MSG-030 `GET /api/admin/contact-settings`). */
export type ContactSettings = {
  formEnabled: boolean;
  spamProtection: boolean;
  replyTimeLabel: string;
  bookCallLabel: string;
  bookCallUrl: string | null;
  topics: string[];
  quickReplies: string[];
  retentionDays: RetentionDays | null;
  pageVisible: boolean;
  pageTitle: string;
  pageIntro: string;
  pageBody: RichTextDoc | null;
  pageBodyText: string;
  pageMetaTitle: string | null;
  pageMetaDescription: string | null;
  pageIndexed: boolean;
  pageContentUpdatedAt: string | null;
  version: number;
};

/** The public settings view (MSG-002): no version, retention, quick replies or topics. */
export type PublicContactSettings = Omit<
  ContactSettings,
  "version" | "retentionDays" | "quickReplies" | "topics"
>;

/** The defaults a database without the row reads (MSG-001, MSG-002): version 0 before the first save. */
export const CONTACT_SETTINGS_DEFAULTS: ContactSettings = {
  formEnabled: true,
  spamProtection: true,
  replyTimeLabel: "",
  bookCallLabel: "",
  bookCallUrl: null,
  topics: [],
  quickReplies: [],
  retentionDays: 365,
  pageVisible: true,
  pageTitle: "",
  pageIntro: "",
  pageBody: null,
  pageBodyText: "",
  pageMetaTitle: null,
  pageMetaDescription: null,
  pageIndexed: true,
  pageContentUpdatedAt: null,
  version: 0,
};

/** One social link of the Connect row (MSG-011, MSG-071): an enabled, supported profile link. */
export type LetsTalkSocial = { platform: SocialPlatform; href: string; handle: string };

/** Everything the Let's Talk block shows (MSG-002), from contact settings, site settings and the profile. */
export type LetsTalkContent = {
  email: string | null;
  replyTimeLabel: string;
  bookCall: { label: string; url: string } | null;
  formEnabled: boolean;
  socials: LetsTalkSocial[];
};

/** The Contact page (MSG-080, MSG-081): its own fields plus the Let's Talk content it embeds. */
export type ContactPageView = {
  visible: boolean;
  title: string;
  intro: string;
  body: RichTextDoc | null;
  bodyText: string;
  metaTitle: string | null;
  metaDescription: string | null;
  indexed: boolean;
  contentUpdatedAt: string | null;
  content: LetsTalkContent;
};

// C0/C1 controls and bidi overrides never belong in a one-line setting.
const UNSAFE_LINE = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u;

/** A trimmed, NFC one-line text of at most `max` code points (empty allowed). */
function line(max: number) {
  return z
    .string()
    .transform((value) => value.normalize("NFC").trim())
    .refine((value) => codePoints(value) <= max, `Keep it under ${max} characters`)
    .refine((value) => !UNSAFE_LINE.test(value), "Remove line breaks and special characters");
}

/** A required one-line label of 1..`max` code points. */
function label(max: number) {
  return line(max).refine((value) => value.length > 0, "Enter a label");
}

/** An optional one-line text where empty means "use the fallback" (stored null). */
function optionalLine(max: number) {
  return line(max)
    .nullable()
    .transform((value) => (value ? value : null));
}

/**
 * An absolute `https:` URL of at most 500 characters without credentials, or null; an empty field is null (MSG-008).
 */
const bookCallUrlSchema = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? null : value),
  z
    .string()
    .trim()
    // A cheap cap before parsing; the 500 limit is checked on the stored form below.
    .max(CONTACT_SETTINGS_LIMITS.bookCallUrl * 4, "Keep the link under 500 characters")
    .refine((value) => {
      try {
        const url = new URL(value);
        // No user name or password in the link: it is shown on the public site (MSG-008).
        return url.protocol === "https:" && Boolean(url.hostname) && !url.username && !url.password;
      } catch {
        return false;
      }
    }, "Enter a full https:// link")
    // Stored in the URL parser's normal form (lower-case host, encoded path), as the site will link it.
    .transform((value) => new URL(value).href)
    // The limit applies to the normal form that is stored, so a stored link always saves again (Task 3 review).
    .refine(
      (href) => href.length <= CONTACT_SETTINGS_LIMITS.bookCallUrl,
      "Keep the link under 500 characters",
    )
    .nullable(),
);

/** The comparison form of a topic: NFC and lower-cased, so "Job" and "job" are the same topic (MSG-008). */
export const topicKey = (topic: string): string => topic.normalize("NFC").toLowerCase();

const topicsSchema = z
  .array(label(CONTACT_SETTINGS_LIMITS.topic))
  .max(CONTACT_SETTINGS_LIMITS.topics, `Keep at most ${CONTACT_SETTINGS_LIMITS.topics} topics`)
  .superRefine((topics, ctx) => {
    const seen = new Set<string>();
    topics.forEach((topic, index) => {
      const key = topicKey(topic);
      if (seen.has(key))
        ctx.addIssue({ code: "custom", path: [index], message: "This topic is already listed" });
      seen.add(key);
    });
  });

const quickRepliesSchema = z
  .array(
    z
      .string()
      .transform((value) => value.normalize("NFC").trim())
      .refine(
        (value) => value.length > 0 && codePoints(value) <= CONTACT_SETTINGS_LIMITS.quickReply,
        `Write 1 to ${CONTACT_SETTINGS_LIMITS.quickReply} characters`,
      ),
  )
  .max(
    CONTACT_SETTINGS_LIMITS.quickReplies,
    `Keep at most ${CONTACT_SETTINGS_LIMITS.quickReplies} quick replies`,
  );

/** True when the document holds an image anywhere (the Contact page body has none, OD-241). */
function hasImage(node: unknown): boolean {
  if (!node || typeof node !== "object") return false;
  const n = node as { type?: unknown; content?: unknown };
  if (n.type === "image") return true;
  return Array.isArray(n.content) && n.content.some(hasImage);
}

/** The "Good to know" body: a rich-text document (RTE schema) without images, or null. */
const pageBodySchema = richTextInputSchema
  .refine((doc) => !hasImage(doc), "Images are not supported here")
  .nullable();

/**
 * A partial contact settings save (MSG-008): each card sends only its own fields. Cross-field rules that depend on
 * the stored row (a Book a call label needs a URL) are checked by the service on the merged values.
 */
export const contactSettingsPatchSchema = z
  .object({
    formEnabled: z.boolean(),
    spamProtection: z.boolean(),
    replyTimeLabel: line(CONTACT_SETTINGS_LIMITS.replyTimeLabel),
    bookCallLabel: line(CONTACT_SETTINGS_LIMITS.bookCallLabel),
    bookCallUrl: bookCallUrlSchema,
    topics: topicsSchema,
    quickReplies: quickRepliesSchema,
    retentionDays: z.literal(retentionDayChoices).nullable(),
    pageVisible: z.boolean(),
    pageTitle: line(CONTACT_SETTINGS_LIMITS.pageTitle),
    pageIntro: line(CONTACT_SETTINGS_LIMITS.pageIntro),
    pageBody: pageBodySchema,
    pageMetaTitle: optionalLine(CONTACT_SETTINGS_LIMITS.pageMetaTitle),
    pageMetaDescription: optionalLine(CONTACT_SETTINGS_LIMITS.pageMetaDescription),
    pageIndexed: z.boolean(),
  })
  .partial()
  .strict()
  .refine((patch) => Object.keys(patch).length > 0, "Nothing to change");
export type ContactSettingsPatch = z.output<typeof contactSettingsPatchSchema>;
