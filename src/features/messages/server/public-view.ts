import type { ProfileSocialLinkRow } from "@/server/db/schema";
import { connectLinks } from "../lib/visibility";
import type {
  ContactPageView,
  ContactSettings,
  LetsTalkContent,
  PublicContactSettings,
} from "../schemas/contact-settings";

/**
 * The public settings view (MSG-002): an explicit allow-list copy, so the version, the retention period, the quick
 * replies and the topics never reach a public read.
 */
export function toPublicContactSettings(settings: ContactSettings): PublicContactSettings {
  return {
    formEnabled: settings.formEnabled,
    spamProtection: settings.spamProtection,
    replyTimeLabel: settings.replyTimeLabel,
    bookCallLabel: settings.bookCallLabel,
    bookCallUrl: settings.bookCallUrl,
    pageVisible: settings.pageVisible,
    pageTitle: settings.pageTitle,
    pageIntro: settings.pageIntro,
    pageBody: settings.pageBody,
    pageBodyText: settings.pageBodyText,
    pageMetaTitle: settings.pageMetaTitle,
    pageMetaDescription: settings.pageMetaDescription,
    pageIndexed: settings.pageIndexed,
    pageContentUpdatedAt: settings.pageContentUpdatedAt,
  };
}

/** The Book a call label when the owner set only the link. */
export const BOOK_CALL_FALLBACK_LABEL = "Book a call";

/**
 * The Let's Talk content (MSG-002) from its three sources: the contact settings, `site_settings.contact_email` and
 * the published profile's social links (only enabled, supported web links, MSG-011).
 */
export function letsTalkContentOf(input: {
  settings: PublicContactSettings;
  contactEmail: string | null;
  socialLinks: readonly ProfileSocialLinkRow[];
}): LetsTalkContent {
  const email = input.contactEmail?.trim() || null;
  const url = input.settings.bookCallUrl;
  return {
    email,
    replyTimeLabel: input.settings.replyTimeLabel,
    bookCall: url ? { label: input.settings.bookCallLabel || BOOK_CALL_FALLBACK_LABEL, url } : null,
    formEnabled: input.settings.formEnabled,
    socials: connectLinks(input.socialLinks),
  };
}

/** The Contact page view (MSG-080): the page fields and the Let's Talk content it embeds. */
export function contactPageViewOf(
  settings: PublicContactSettings,
  content: LetsTalkContent,
): ContactPageView {
  return {
    visible: settings.pageVisible,
    title: settings.pageTitle,
    intro: settings.pageIntro,
    body: settings.pageBody,
    bodyText: settings.pageBodyText,
    metaTitle: settings.pageMetaTitle,
    metaDescription: settings.pageMetaDescription,
    indexed: settings.pageIndexed,
    contentUpdatedAt: settings.pageContentUpdatedAt,
    content,
  };
}
