// Client entry of the messages feature: re-exports client components without a "use client" directive of its own,
// so each component keeps its own client boundary (same rule as the tech stack feature's client barrel).
export {
  MessagesInbox,
  type MessagesInboxProps,
  type MessagesInboxSettings,
} from "./components/admin/messages-inbox";
export {
  ContactSettingsSection,
  type ContactSettingsSectionProps,
} from "./components/settings/contact-settings-section";
export {
  ContactFormCard,
  type ContactFormCardProps,
} from "./components/settings/contact-form-card";
export {
  ContactPageCard,
  type ContactPageCardProps,
} from "./components/settings/contact-page-card";
