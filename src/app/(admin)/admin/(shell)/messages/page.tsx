import { requireAdminPage } from "@/features/admin-shell";
import { readContactSettings, readInbox, readInboxSearch, readMessage } from "@/features/messages";
import { MessagesInbox } from "@/features/messages/client";
import { readSiteSettings } from "@/features/site-settings";
import { getDb } from "@/server/db/client";
import { getEnv } from "@/server/env";

export const metadata = { title: "Messages" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/**
 * `/admin/messages` (MSG-050..MSG-059, Figma `95:2162`): the uncached first page of the tab and search in the URL,
 * the message of `?id` (never marked read here: the client sends `read: true` when the owner opens it, MSG-030), the
 * owner's topics and quick replies, the site contact email and title, and the site URL for "Copy portfolio link".
 */
export default async function AdminMessagesPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAdminPage("/admin/messages");
  const db = getDb();
  const search = readInboxSearch(await searchParams);
  const [inbox, message, contact, site] = await Promise.all([
    readInbox({ status: search.tab, q: search.q || undefined }, { db }),
    search.id ? readMessage(search.id, { db }) : null,
    readContactSettings({ db }),
    readSiteSettings(db),
  ]);
  // A failed read is the admin error boundary (MSG-058); the query here is always valid.
  if (!inbox.ok) throw new Error("The inbox could not be read");
  return (
    <MessagesInbox
      initial={inbox.page}
      selected={message?.ok ? message.message : null}
      settings={{
        topics: contact.topics,
        quickReplies: contact.quickReplies,
        contactEmail: site.contactEmail ?? null,
        siteTitle: site.title,
        siteUrl: getEnv().NEXT_PUBLIC_SITE_URL,
      }}
    />
  );
}
