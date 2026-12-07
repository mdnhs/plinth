import { eq } from "drizzle-orm";
import { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/server/db/client";
import { contactSettings, homepageLayout, profile, siteSettings } from "@/server/db/schema";
import { seed } from "@/server/db/seed";
import {
  SAMPLE_CONTACT_EMAIL,
  SAMPLE_CONTACT_SECTION,
  SAMPLE_CONTACT_SETTINGS,
  seedSample,
} from "@/server/db/seed-sample";
import { resetTestDb } from "@/server/db/test-helpers";
import { testDbNotReadyReason } from "@/server/db/test-ready";

const revalidatedTags: string[] = [];
const cacheTagCalls: string[][] = [];
vi.mock("next/cache", () => ({
  cacheTag: (...tags: string[]) => {
    cacheTagCalls.push(tags);
  },
  cacheLife: () => {},
  revalidateTag: (tag: string) => {
    revalidatedTags.push(tag);
  },
  revalidatePath: () => {},
}));

const testUrl = process.env.TEST_DATABASE_URL;
vi.mock("@/server/db/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/db/client")>();
  let db: ReturnType<typeof actual.createDb> | undefined;
  return {
    ...actual,
    getDb: () => {
      db ??= actual.createDb(process.env.TEST_DATABASE_URL!);
      return db.db;
    },
  };
});

async function notReadyReason(): Promise<string | undefined> {
  const base = await testDbNotReadyReason(testUrl);
  if (base) return base;
  const probe = new Pool({ connectionString: testUrl, max: 1, connectionTimeoutMillis: 5000 });
  try {
    await probe.query("select 1 from contact_settings limit 1");
    return undefined;
  } catch {
    return "contact_settings table missing (run `pnpm db:migrate:test`)";
  } finally {
    await probe.end().catch(() => {});
  }
}

const notReady = await notReadyReason();
if (notReady) {
  const message = `Integration tests need a prepared test branch: ${notReady}`;
  if (process.env.CI) {
    it("[MSG-002] the test database is prepared in CI", () => {
      throw new Error(message);
    });
  } else {
    console.warn(`[skipped] ${message}`);
  }
}

const { getDb } = await import("@/server/db/client");
const settings = await import("../server/settings");
const { readSettingsRow } = await import("../server/queries");
const { CONTACT_SETTINGS_DEFAULTS } = await import("../schemas/contact-settings");

const T0 = new Date("2026-12-10T12:00:00Z");
const at = (ms: number) => () => new Date(T0.getTime() + ms);

const doc = (text: string) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

/** The fields the public view must never carry (MSG-002). */
const PRIVATE_KEYS = ["version", "retentionDays", "quickReplies", "topics"];

describe.skipIf(Boolean(notReady))("contact settings", { timeout: 120_000 }, () => {
  const db = getDb();

  beforeEach(async () => {
    await resetTestDb();
    await seed(db);
    revalidatedTags.length = 0;
    cacheTagCalls.length = 0;
  });

  afterAll(async () => {
    await (db.$client as Pool).end().catch(() => {});
  });

  async function save(patch: unknown, version: number, now = at(0)) {
    return settings.saveContactSettings(patch, version, { now });
  }

  it("[MSG-002] without a row the cached public read is the defaults, tagged contact, with no private field", async () => {
    const view = await settings.getContactSettings();
    expect(cacheTagCalls).toContainEqual(["contact"]);
    for (const key of PRIVATE_KEYS) expect(view).not.toHaveProperty(key);
    expect(view).toMatchObject({
      formEnabled: true,
      spamProtection: true,
      replyTimeLabel: "",
      bookCallUrl: null,
      pageVisible: true,
      pageBody: null,
    });
    // The default seed creates no row.
    expect(await db.select().from(contactSettings)).toEqual([]);
    expect(await settings.readContactSettings()).toEqual(CONTACT_SETTINGS_DEFAULTS);
  });

  it("[MSG-002] a missing table reads as the defaults and never throws", async () => {
    const missing = {
      select: () => {
        throw Object.assign(new Error('relation "contact_settings" does not exist'), {
          code: "42P01",
        });
      },
    } as unknown as Db;
    expect(await readSettingsRow(missing)).toEqual(CONTACT_SETTINGS_DEFAULTS);
  });

  it("[MSG-002] the Let's Talk content joins the settings, the site's contact email and the published socials", async () => {
    await seedSample(db);
    cacheTagCalls.length = 0;
    const content = await settings.getLetsTalkContent();
    expect(cacheTagCalls).toContainEqual(["contact", "site-settings", "profile"]);
    expect(content).toEqual({
      email: SAMPLE_CONTACT_EMAIL,
      replyTimeLabel: "Usually replies within 24 hours",
      bookCall: { label: "Book a 15-min call", url: SAMPLE_CONTACT_SETTINGS.bookCallUrl },
      formEnabled: true,
      // The sample profile's enabled web links; its email link is the Direct inbox, not Connect.
      socials: [
        { platform: "github", href: "https://github.com/alexrivera", handle: "@alexrivera" },
        { platform: "linkedin", href: "https://linkedin.com/in/alexrivera", handle: "@alexrivera" },
        { platform: "facebook", href: "https://facebook.com/alexrivera", handle: "@alexrivera" },
      ],
    });
    const page = await settings.getContactPage();
    expect(page).toMatchObject({
      visible: true,
      title: "Let’s talk",
      intro: SAMPLE_CONTACT_SETTINGS.pageIntro,
      bodyText:
        "Good to know Open to full-time roles and freelance projects Based in Lisbon (WET), happy to overlap with US and EU hours Most freelance projects run 4–12 weeks",
      indexed: true,
      content,
    });
    for (const key of PRIVATE_KEYS) expect(page).not.toHaveProperty(key);
    // An unpublished profile and no contact email: no Direct inbox and no Connect.
    await db.update(profile).set({ publishedAt: null });
    await db.update(siteSettings).set({ contactEmail: null });
    const bare = await settings.getLetsTalkContent();
    expect(bare).toMatchObject({ email: null, socials: [] });
  });

  it("[MSG-002] the sample seed is idempotent and never overwrites owner values", async () => {
    await seedSample(db);
    const [layout] = await db.select().from(homepageLayout);
    expect(layout!.sections.find((s) => s.type === "contact")).toEqual({
      type: "contact",
      visible: true,
      ...SAMPLE_CONTACT_SECTION,
    });
    await db.update(contactSettings).set({ replyTimeLabel: "Owner's own" });
    await db.update(siteSettings).set({ contactEmail: "owner@example.com" });
    await seedSample(db);
    const [row] = await db.select().from(contactSettings);
    expect(row!.replyTimeLabel).toBe("Owner's own");
    const [site] = await db.select().from(siteSettings);
    expect(site!.contactEmail).toBe("owner@example.com");
    expect(await db.select().from(contactSettings)).toHaveLength(1);
  });

  it("[MSG-008] a save creates the row on first use, revalidates contact, and the next read returns it", async () => {
    const result = await save(
      {
        replyTimeLabel: "Usually replies within 24 hours",
        bookCallLabel: "Book a call",
        bookCallUrl: "https://cal.example.test/x",
        topics: ["Job", "Freelance"],
        retentionDays: 90,
      },
      0,
    );
    expect(result).toMatchObject({
      ok: true,
      settings: { version: 1, topics: ["Job", "Freelance"], retentionDays: 90 },
    });
    expect(revalidatedTags).toEqual(["contact"]);
    expect(await settings.getContactSettings()).toMatchObject({
      replyTimeLabel: "Usually replies within 24 hours",
      bookCallUrl: "https://cal.example.test/x",
    });
    // Partial: another card's save keeps these.
    expect(await save({ formEnabled: false }, 1)).toMatchObject({
      ok: true,
      settings: {
        version: 2,
        formEnabled: false,
        replyTimeLabel: "Usually replies within 24 hours",
      },
    });
  });

  it("[MSG-008] a stale version is a 409 that writes and revalidates nothing", async () => {
    await save({ replyTimeLabel: "First" }, 0);
    revalidatedTags.length = 0;
    expect(await save({ replyTimeLabel: "Second" }, 0)).toEqual({
      ok: false,
      code: "version_conflict",
    });
    expect(revalidatedTags).toEqual([]);
    const [row] = await db.select().from(contactSettings).where(eq(contactSettings.id, 1));
    expect(row).toMatchObject({ replyTimeLabel: "First", version: 1 });
  });

  it("[MSG-008] a Book a call label without a URL is refused at bookCallUrl; invalid fields write nothing", async () => {
    expect(await save({ bookCallLabel: "Book a call" }, 0)).toEqual({
      ok: false,
      code: "validation_failed",
      issues: [{ path: ["bookCallUrl"], message: "Add the link for this label" }],
    });
    await save({ bookCallLabel: "Book a call", bookCallUrl: "https://cal.example.test/x" }, 0);
    expect(await save({ bookCallUrl: null }, 1)).toMatchObject({
      ok: false,
      issues: [{ path: ["bookCallUrl"] }],
    });
    expect(await save({ bookCallUrl: null, bookCallLabel: "" }, 1)).toMatchObject({ ok: true });
    expect(await save({ topics: ["Job", "JOB"] }, 2)).toMatchObject({
      ok: false,
      code: "validation_failed",
    });
    const [row] = await db.select().from(contactSettings);
    expect(row).toMatchObject({ version: 2, topics: [] });
  });

  it("[MSG-008] the body is stored with its plain text; the content date moves only for title, intro or body", async () => {
    const first = await save({ pageTitle: "Let’s talk", pageBody: doc("Good to know") }, 0, at(0));
    expect(first).toMatchObject({
      ok: true,
      settings: {
        pageBody: doc("Good to know"),
        pageBodyText: "Good to know",
        pageContentUpdatedAt: T0.toISOString(),
      },
    });
    // Visibility, indexing, meta and the same title again leave the content date.
    await save({ pageVisible: false, pageIndexed: false, pageMetaTitle: "Contact" }, 1, at(1000));
    await save({ pageTitle: "Let’s talk" }, 2, at(2000));
    await save({ pageBody: doc("Good to know") }, 3, at(3000));
    let [row] = await db.select().from(contactSettings);
    expect(row!.pageContentUpdatedAt?.toISOString()).toBe(T0.toISOString());
    // A changed intro, body or title moves it.
    await save({ pageIntro: "Hello" }, 4, at(4000));
    [row] = await db.select().from(contactSettings);
    expect(row!.pageContentUpdatedAt?.toISOString()).toBe(at(4000)().toISOString());
    await save({ pageBody: { type: "doc", content: [{ type: "paragraph" }] } }, 5, at(5000));
    [row] = await db.select().from(contactSettings);
    expect(row).toMatchObject({ pageBody: null, pageBodyText: "" });
    expect(row!.pageContentUpdatedAt?.toISOString()).toBe(at(5000)().toISOString());
  });
});
