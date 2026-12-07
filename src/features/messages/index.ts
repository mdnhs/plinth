// Messages, the Contact page and Let's Talk (MSG). Server-safe barrel: data, service, settings and pure helpers.
// Registrations (nav count, Overview, Sections summary, contact link, sitemap) arrive with the API in Task 3.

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
  type MessagesDeps,
} from "./server/inbox";
export {
  getContactPage,
  getContactSettings,
  getLetsTalkContent,
  readContactSettings,
  saveContactSettings,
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
