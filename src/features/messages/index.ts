// Messages, the Contact page and Let's Talk (MSG). Server-safe barrel: the API, data, service, settings, pure helpers
// and the registrations.
import { registerMessagesHooks } from "./server/registrations";

// The unread nav badge, the Sections summary, the sitemap entry and the admin Overview (MSG-059, MSG-082, MSG-085,
// MSG-087). Importing the barrel registers them; pages that need them import it for that side effect.
registerMessagesHooks();

export {
  CONTACT_MAX_BODY_BYTES,
  publicContactRoutes,
  type MessagesDeps,
} from "./api/contact-routes";
export {
  ADMIN_CACHE_CONTROL,
  ADMIN_MESSAGES_MAX_BODY_BYTES,
  MESSAGES_ADMIN_PREFIXES,
  adminMessageRoutes,
  messagesAdminNoStore,
} from "./api/admin-messages-routes";
export { adminContactSettingsRoutes } from "./api/admin-contact-settings-routes";
export { requireSiteOrigin, siteOrigin } from "./server/site-origin";
// The client address a public budget counts (an IPv6 address by its /64); the GitHub Retry reuses it (GHB-035).
export { contactClientKey } from "./lib/client-key";
export {
  contactSectionPresence,
  contactSitemapEntries,
  contactSummary,
  messagesNavCount,
  registerMessagesHooks,
  type MessagesHookDeps,
} from "./server/registrations";
export {
  messagesOverviewSource,
  registerMessagesOverview,
  type MessagesOverviewDeps,
} from "./server/overview";
export {
  contactHref,
  contactHrefOf,
  contactPagePublic,
  type ContactLinkDeps,
} from "./server/contact-link";

export {
  MAX_VERSION,
  MESSAGE_ERRORS,
  MESSAGE_LIMITS,
  codePoints,
  contactSubmissionSchema,
  inboxQuerySchema,
  inboxStatuses,
  isAcceptableEmail,
  messageInputSchema,
  messagePatchSchema,
  messageSources,
  messageStatuses,
  messageVersionSchema,
  normaliseBody,
  type ContactSubmission,
  type InboxCounts,
  type InboxMessage,
  type InboxMessageSummary,
  type InboxPage,
  type InboxQuery,
  type InboxStatus,
  type MessageInput,
  type MessagePatch,
  type MessagePatchInput,
} from "./schemas/messages";
export {
  CONTACT_SETTINGS_DEFAULTS,
  CONTACT_SETTINGS_LIMITS,
  contactSettingsPatchSchema,
  retentionDayChoices,
  topicKey,
  type ContactPageView,
  type ContactSettings,
  type ContactSettingsPatch,
  type LetsTalkContent,
  type LetsTalkSocial,
  type PublicContactSettings,
  type RetentionDays,
} from "./schemas/contact-settings";
export {
  createMessage,
  deleteMessage,
  markAllRead,
  readInbox,
  readMessage,
  readNewestUnread,
  readRecentMessages,
  readUnreadCount,
  restoreMessage,
  updateMessage,
  type InboxDeps,
} from "./server/inbox";
export {
  getContactPage,
  getContactSettings,
  getLetsTalkContent,
  readContactSettings,
  saveContactSettings,
  saveParsedContactSettings,
  type ContactSettingsDeps,
} from "./server/settings";
export { purgeBestEffort, purgeMessages, type PurgeDeps } from "./server/purge";
export {
  BOOK_CALL_FALLBACK_LABEL,
  contactPageViewOf,
  letsTalkContentOf,
  toPublicContactSettings,
} from "./server/public-view";
export { MessagesStoreError, type MessagesFailure, type MessagesIssue } from "./server/errors";
export {
  CONNECT_PLATFORMS,
  connectLinks,
  hasLetsTalkContent,
  letsTalkParts,
  type LetsTalkParts,
  type LetsTalkPartsInput,
} from "./lib/visibility";
export {
  SENDER_TINTS,
  firstLine,
  inboxTime,
  letsTalkSummary,
  receivedLabel,
  senderInitials,
  senderTint,
  socialHandle,
  unreadLabel,
  viaLabel,
  type SenderTint,
} from "./lib/format";
export { MAILTO_MAX_LENGTH, replyMailto, replySubject } from "./lib/mailto";
export { readInboxSearch, type InboxSearch } from "./lib/admin";
export { getLetsTalkHome } from "./server/home";
export { LetsTalkSection, type LetsTalkSectionProps } from "./components/public/lets-talk-section";
export { CONTACT_PAGE_FALLBACK_TITLE, ContactPage } from "./components/public/contact-page";
export {
  CONTACT_TOKEN_MAX_AGE_MS,
  CONTACT_TOKEN_MIN_AGE_MS,
  createContactCrypto,
  hashClientKey,
  signContactToken,
  verifyContactToken,
  type ContactCrypto,
  type ContactTokenCheck,
} from "./lib/contact-crypto";
