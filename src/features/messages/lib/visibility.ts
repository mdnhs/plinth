import type { SocialPlatform } from "@/server/db/schema";
import type { LetsTalkSocial } from "../schemas/contact-settings";
import { socialHandle } from "./format";

/** The platforms the Connect row shows (MSG-011, MSG-071): profile links with a handle. Email is the Direct inbox. */
export const CONNECT_PLATFORMS = [
  "github",
  "linkedin",
  "facebook",
  "x",
  "website",
] as const satisfies readonly SocialPlatform[];

const isConnectPlatform = (platform: string): platform is (typeof CONNECT_PLATFORMS)[number] =>
  (CONNECT_PLATFORMS as readonly string[]).includes(platform);

/** True for an absolute `http:` or `https:` URL (a profile link is never a `javascript:` or `mailto:` href). */
function isWebUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && Boolean(url.hostname);
  } catch {
    return false;
  }
}

/** A stored profile link (`profile.social_links`). */
export type ProfileLinkInput = { platform: SocialPlatform; url: string; enabled: boolean };

/** The Connect links (MSG-011): enabled, supported, web URLs only, in the stored order, with their handles. */
export function connectLinks(links: readonly ProfileLinkInput[]): LetsTalkSocial[] {
  return links
    .filter((link) => link.enabled && isConnectPlatform(link.platform) && isWebUrl(link.url))
    .map((link) => ({ platform: link.platform, href: link.url, handle: socialHandle(link) }));
}

/** What decides the Let's Talk blocks (MSG-011). */
export type LetsTalkPartsInput = {
  email: string | null;
  formEnabled: boolean;
  socials: readonly { platform: string; href: string }[];
  replyTimeLabel: string;
  bookCall: { label: string; url: string } | null;
};

/** Which Let's Talk blocks render (MSG-011). */
export type LetsTalkParts = {
  /** The eyebrow, the email and Copy: only with an email. */
  directInbox: boolean;
  /** The reply-time pill and Book a call, inside Direct inbox: only with a label or a link. */
  availability: boolean;
  /** The 1px rule after Direct inbox: only when another block follows it. */
  separator: boolean;
  /** The three-step form: only while enabled. */
  form: boolean;
  /** Connect: only with at least one enabled supported link. */
  connect: boolean;
};

/**
 * The one rule set for the Let's Talk content (MSG-011), used by the home section, the Contact page, the section
 * presence, the contact link provider and the Sections summary. Availability lives inside Direct inbox (as drawn,
 * `125:1297`), so it shows only with an email.
 */
export function letsTalkParts(input: LetsTalkPartsInput): LetsTalkParts {
  const directInbox = Boolean(input.email?.trim());
  const form = input.formEnabled;
  const connect = input.socials.some(
    (social) => isConnectPlatform(social.platform) && isWebUrl(social.href),
  );
  const availability =
    directInbox && (Boolean(input.replyTimeLabel.trim()) || Boolean(input.bookCall?.url));
  return { directInbox, availability, separator: directInbox && (form || connect), form, connect };
}

/** True when any Let's Talk block renders (MSG-011): the section and the page exist only then. */
export function hasLetsTalkContent(input: LetsTalkPartsInput): boolean {
  const parts = letsTalkParts(input);
  return parts.directInbox || parts.form || parts.connect;
}
