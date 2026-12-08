import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearOverviewSources,
  collectOverviewData,
  readAdminNavCounts,
} from "@/features/admin-shell";
import type { HomepageLayout, SectionConfig } from "@/features/sections";
import { getRenderedSections, readSectionSummaries } from "@/features/sections";
import { getContactHref } from "@/features/pages";
import { buildSitemap } from "@/features/seo";
import type { ContactPageView, LetsTalkContent } from "../schemas/contact-settings";
import type { InboxMessageSummary } from "../schemas/messages";

vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: () => {},
  revalidatePath: () => {},
}));

const { registerMessagesHooks, contactSummary, contactSitemapEntries, contactSectionPresence } =
  await import("../server/registrations");
const { contactHref, contactHrefOf } = await import("../server/contact-link");
const { messagesOverviewSource } = await import("../server/overview");

const SITE = "https://site.example.test";
const NOW = new Date("2026-12-10T12:00:00Z");

const content = (overrides: Partial<LetsTalkContent> = {}): LetsTalkContent => ({
  email: "hello@alexrivera.dev",
  replyTimeLabel: "Usually replies within 24 hours",
  bookCall: { label: "Book a 15-min call", url: "https://cal.example.test/alex" },
  formEnabled: true,
  socials: [{ platform: "github", href: "https://github.com/alexrivera", handle: "@alexrivera" }],
  ...overrides,
});
const EMPTY = content({
  email: null,
  replyTimeLabel: "",
  bookCall: null,
  formEnabled: false,
  socials: [],
});

const page = (overrides: Partial<ContactPageView> = {}): ContactPageView => ({
  visible: true,
  title: "Let’s talk",
  intro: "",
  body: null,
  bodyText: "",
  metaTitle: null,
  metaDescription: null,
  indexed: true,
  contentUpdatedAt: "2026-12-01T09:00:00.000Z",
  content: content(),
  ...overrides,
});

const layout = (contact: Partial<SectionConfig> | null): HomepageLayout => ({
  sections: [
    { type: "experience", visible: true },
    ...(contact ? [{ type: "contact" as const, visible: true, ...contact }] : []),
  ],
  version: 1,
  updatedAt: null,
});

const summary = (overrides: Partial<InboxMessageSummary> = {}): InboxMessageSummary => ({
  id: "00000000-0000-4000-8000-000000000001",
  name: "Sample sender A",
  email: "sender.a@example.com",
  firstLine: "A frontend role at your team",
  topic: null,
  status: "new",
  unread: true,
  createdAt: "2026-12-10T11:00:00.000Z",
  version: 1,
  ...overrides,
});

describe("messages registrations", () => {
  beforeEach(() => {
    clearOverviewSources();
  });

  it("[MSG-059] the Messages nav count is the unread count with the unread variant, absent at zero", async () => {
    let unread = 3;
    registerMessagesHooks({
      readUnreadCount: async () => unread,
      readLetsTalk: async () => content(),
    });
    expect((await readAdminNavCounts())["/admin/messages"]).toEqual({
      count: 3,
      variant: "unread",
    });
    unread = 0;
    expect((await readAdminNavCounts())["/admin/messages"]).toBeUndefined();
  });

  it("[MSG-087] the Sections summary names the shown parts, first letter capitalised", () => {
    expect(contactSummary(content())).toEqual({ text: "Email, 3-step form, socials" });
    expect(contactSummary(content({ email: null, socials: [] }))).toEqual({ text: "3-step form" });
    expect(contactSummary(content({ formEnabled: false }))).toEqual({ text: "Email, socials" });
    expect(contactSummary(content({ formEnabled: false, email: null }))).toEqual({
      text: "Socials",
    });
    expect(contactSummary(EMPTY)).toEqual({ text: "Nothing to show yet" });
  });

  it("[MSG-087] the summary is registered for the contact section row", async () => {
    registerMessagesHooks({ readUnreadCount: async () => 0, readLetsTalk: async () => content() });
    expect((await readSectionSummaries()).contact).toEqual({ text: "Email, 3-step form, socials" });
  });

  it("[MSG-011] the Sections summary consumer: an empty part reaches no word of the summary", () => {
    // A blank email, a link of an unsupported platform and a non-web URL are empty parts.
    const blank = content({
      email: "  ",
      formEnabled: false,
      socials: [
        { platform: "email" as never, href: "mailto:a@example.com", handle: "a" },
        { platform: "github", href: "javascript:alert(1)", handle: "@x" },
      ],
    });
    expect(contactSummary(blank)).toEqual({ text: "Nothing to show yet" });
  });

  it("[MSG-044] the section presence follows the Let's Talk content rule", () => {
    expect(contactSectionPresence(content())).toBe(true);
    expect(contactSectionPresence(content({ email: null, formEnabled: false }))).toBe(true);
    expect(contactSectionPresence(EMPTY)).toBe(false);
  });

  it("[MSG-011] the presence consumer: a reply-time label or Book a call alone (no email) is no content", () => {
    expect(contactSectionPresence({ ...EMPTY, replyTimeLabel: "Usually replies in a day" })).toBe(
      false,
    );
    expect(
      contactSectionPresence({
        ...EMPTY,
        bookCall: { label: "Book", url: "https://cal.example.test" },
      }),
    ).toBe(false);
  });

  it("[MSG-042] the contact link is /contact while the page is public", () => {
    expect(contactHrefOf(page(), layout({ visible: true }))).toBe("/contact");
    expect(contactHrefOf(page(), layout(null))).toBe("/contact");
  });

  it("[MSG-042] the contact link is /#contact while only the home section renders", () => {
    expect(contactHrefOf(page({ visible: false }), layout({ visible: true }))).toBe("/#contact");
  });

  it("[MSG-042] there is no contact link when neither the page nor the section renders", () => {
    expect(contactHrefOf(page({ visible: false }), layout({ visible: false }))).toBeNull();
    expect(contactHrefOf(page({ visible: false }), layout(null))).toBeNull();
  });

  it("[MSG-042] the provider reads the cached page view and layout", async () => {
    expect(
      await contactHref({
        readContactPage: async () => page({ visible: false }),
        readLayout: async () => layout({ visible: true }),
      }),
    ).toBe("/#contact");
  });

  it("[MSG-042] [MSG-044] the hooks register the contact link provider and the contact section presence", async () => {
    const register = (letsTalk: LetsTalkContent, view: ContactPageView) =>
      registerMessagesHooks({
        readUnreadCount: async () => 0,
        readLetsTalk: async () => letsTalk,
        readContactPage: async () => view,
        readLayout: async () => layout({ visible: true }),
      });
    const contactRendered = async () =>
      (await getRenderedSections({ readLayout: async () => layout({ visible: true }) })).some(
        (section) => section.id === "contact",
      );
    register(content(), page());
    expect(await getContactHref()).toBe("/contact");
    expect(await contactRendered()).toBe(true);
    register(content(), page({ visible: false }));
    expect(await getContactHref()).toBe("/#contact");
    register(EMPTY, page({ visible: false, content: EMPTY }));
    expect(await getContactHref()).toBeNull();
    expect(await contactRendered()).toBe(false);
  });

  it("[MSG-011] the link provider consumer: a visible page or section without content is no link", () => {
    expect(contactHrefOf(page({ content: EMPTY }), layout({ visible: true }))).toBeNull();
    expect(
      contactHrefOf(page({ visible: false, content: EMPTY }), layout({ visible: true })),
    ).toBeNull();
  });

  it("[MSG-082] the sitemap lists /contact with its content date only while public and indexed", async () => {
    expect(contactSitemapEntries(page())).toEqual([
      { path: "/contact", lastModified: new Date("2026-12-01T09:00:00.000Z") },
    ]);
    expect(contactSitemapEntries(page({ contentUpdatedAt: null }))).toEqual([{ path: "/contact" }]);
    expect(contactSitemapEntries(page({ indexed: false }))).toEqual([]);
    expect(contactSitemapEntries(page({ visible: false }))).toEqual([]);
    expect(contactSitemapEntries(page({ content: EMPTY }))).toEqual([]);

    registerMessagesHooks({
      readUnreadCount: async () => 0,
      readLetsTalk: async () => content(),
      readContactPage: async () => page(),
    });
    // Sources registered by earlier tests read the default (unreachable) database and are skipped with a log line.
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await buildSitemap(SITE)).toContainEqual({
      url: `${SITE}/contact`,
      lastModified: new Date("2026-12-01T09:00:00.000Z"),
    });
  });

  it("[MSG-085] stats count unread messages only; one attention row with the newest unread; five activity rows", async () => {
    const recent = Array.from({ length: 5 }, (_, i) =>
      summary({
        id: `00000000-0000-4000-8000-00000000000${i + 1}`,
        name: `Sample sender ${"ABCDE"[i]}`,
        createdAt: new Date(NOW.getTime() - (i + 1) * 60 * 60_000).toISOString(),
      }),
    );
    const source = messagesOverviewSource({
      readUnreadCount: async () => 2,
      readNewestUnread: async () =>
        summary({ firstLine: `Freelance Next.js project for a booking site ${"x".repeat(60)}` }),
      readRecent: async () => recent,
      now: () => NOW,
    });
    expect(source.id).toBe("messages");
    expect(await source.stats!()).toEqual({ unreadMessages: 2 });
    const [item, ...rest] = await source.attention!();
    expect(rest).toEqual([]);
    expect(item).toEqual({
      id: "messages-unread",
      title: "2 unread messages",
      // The visitor's name travels apart from the first line, so the shell can isolate it in <bdi> (MSG-090).
      detailName: "Sample sender A",
      detail: expect.stringMatching(/^Freelance Next\.js project for a booking/u),
      // The shell draws the arrow after the label (90:1188 "Reply →").
      actionLabel: "Reply",
      href: "/admin/messages?id=00000000-0000-4000-8000-000000000001",
      icon: "inbox",
      tone: "brand",
      // Drawn first in the attention card (90:1188).
      priority: 10,
    });
    const line = item!.detail;
    expect([...line].length).toBeLessThanOrEqual(60);
    expect(line.endsWith("…")).toBe(true);
    const activity = await source.activity!();
    expect(activity).toHaveLength(5);
    expect(activity[0]).toEqual({
      id: "messages-received-00000000-0000-4000-8000-000000000001",
      actor: "Sample sender A",
      verb: "sent a message via",
      subject: "Let’s Talk",
      relativeTime: "1 hour ago",
      icon: "inbox",
    });
    expect(source.checklist).toBeUndefined();
  });

  it("[MSG-085] with no unread message there is no attention row and zero unread", async () => {
    const source = messagesOverviewSource({
      readUnreadCount: async () => 0,
      readNewestUnread: async () => null,
      readRecent: async () => [],
      now: () => NOW,
    });
    expect(await source.stats!()).toEqual({ unreadMessages: 0 });
    expect(await source.attention!()).toEqual([]);
    expect(await source.activity!()).toEqual([]);
  });

  it("[MSG-085] the hooks register the Overview source", async () => {
    registerMessagesHooks({
      readUnreadCount: async () => 4,
      readLetsTalk: async () => content(),
      overview: {
        readUnreadCount: async () => 4,
        readNewestUnread: async () => summary(),
        readRecent: async () => [summary()],
        now: () => NOW,
      },
    });
    const snapshot = await collectOverviewData();
    expect(snapshot.stats.unreadMessages).toBe(4);
    expect(snapshot.attention.map((a) => a.id)).toEqual(["messages-unread"]);
  });
});
