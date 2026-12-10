import { registerAdminNavCount, type AdminNavCount } from "@/features/admin-shell";
import { registerContactLink } from "@/features/pages";
import {
  registerSectionPresence,
  registerSectionSummary,
  type HomepageLayout,
  type SectionSummary,
} from "@/features/sections";
import { registerSitemapSource, type SitemapEntry } from "@/features/seo";
import { letsTalkSummary } from "../lib/format";
import { hasLetsTalkContent, letsTalkParts } from "../lib/visibility";
import type { ContactPageView, LetsTalkContent } from "../schemas/contact-settings";
import { contactHref, contactPagePublic } from "./contact-link";
import { readUnreadCount } from "./inbox";
import { registerMessagesOverview, type MessagesOverviewDeps } from "./overview";
import { getContactPage, getLetsTalkContent } from "./settings";

export type MessagesHookDeps = {
  /** Unread, undeleted messages (default: the uncached count; the admin shell is dynamic). */
  readUnreadCount?: () => Promise<number>;
  /** The Let's Talk content (default: the cached read tagged `contact`, `site-settings`, `profile`). */
  readLetsTalk?: () => Promise<LetsTalkContent>;
  /** The Contact page view (default: the cached read with the same tags). */
  readContactPage?: () => Promise<ContactPageView>;
  /** The homepage layout the contact link reads (default: the cached read tagged `homepage-layout`). */
  readLayout?: () => Promise<HomepageLayout>;
  /** The admin Overview source's reads (MSG-085). */
  overview?: MessagesOverviewDeps;
};

/** The Messages nav count (MSG-059, OD-256): the unread badge, shown only while something is unread. */
export function messagesNavCount(unread: number): AdminNavCount | null {
  return unread > 0 ? { count: unread, variant: "unread" } : null;
}

/** The Sections row meta of the contact section (MSG-087), from the one visibility rule (MSG-011). */
export function contactSummary(content: LetsTalkContent): SectionSummary {
  return { text: letsTalkSummary(letsTalkParts(content)) };
}

/** Whether the contact section renders (MSG-044, PGS-063): the Let's Talk content has a part (MSG-011). */
export function contactSectionPresence(content: LetsTalkContent): boolean {
  return hasLetsTalkContent(content);
}

/**
 * The sitemap entry of the Contact page (MSG-082): `/contact` while it is public (MSG-080) and indexed, dated by its
 * content date (title, intro or body change, MSG-008).
 */
export function contactSitemapEntries(page: ContactPageView): SitemapEntry[] {
  if (!contactPagePublic(page) || !page.indexed) return [];
  return [
    page.contentUpdatedAt
      ? { path: "/contact", lastModified: new Date(page.contentUpdatedAt) }
      : { path: "/contact" },
  ];
}

/**
 * Plugs Messages into the other slices: the unread nav badge (MSG-059), the Sections summary (MSG-087), the section
 * presence (MSG-044, PGS-063), the contact link (MSG-042, PGS-064), the sitemap entry (MSG-082) and the admin
 * Overview (MSG-085). Messages add no admin search content (MSG-086).
 */
export function registerMessagesHooks(deps: MessagesHookDeps = {}): void {
  const unread = deps.readUnreadCount ?? (() => readUnreadCount());
  const readLetsTalk = deps.readLetsTalk ?? getLetsTalkContent;
  const readContactPage = deps.readContactPage ?? getContactPage;

  registerAdminNavCount("/admin/messages", async () => messagesNavCount(await unread()));
  registerSectionSummary("contact", async () => contactSummary(await readLetsTalk()));
  // Both read the cached reads tagged `contact`, `site-settings`, `profile` (and `homepage-layout` for the link), so
  // the cached footer and the home page pick up their tags (PGS-064).
  registerSectionPresence("contact", async () => contactSectionPresence(await readLetsTalk()));
  registerContactLink(() => contactHref({ readContactPage, readLayout: deps.readLayout }));
  // The page view is cached and tagged `contact`, so a settings save refreshes the sitemap too (MSG-008).
  registerSitemapSource(async () => contactSitemapEntries(await readContactPage()));
  registerMessagesOverview(deps.overview);
}
