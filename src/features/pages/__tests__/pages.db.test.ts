import { eq, sql } from "drizzle-orm";
import { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeStorage } from "@/features/storage/testing";
import { homepageLayout, siteFooter, sitePages } from "@/server/db/schema";
import { seed } from "@/server/db/seed";
import { SAMPLE_PAGES, SAMPLE_PROFILE, seedSample } from "@/server/db/seed-sample";
import { resetTestDb } from "@/server/db/test-helpers";
import { testDbNotReadyReason } from "@/server/db/test-ready";

/** Every revalidation and object delete in order, so a test can prove cleanup runs after the revalidation. */
const events: string[] = [];
const revalidatedTags: string[] = [];
const cacheTagCalls: string[][] = [];
const cacheLifeCalls: string[] = [];
vi.mock("next/cache", () => ({
  cacheTag: (...tags: string[]) => {
    cacheTagCalls.push(tags);
  },
  cacheLife: (profile: string) => {
    cacheLifeCalls.push(profile);
  },
  revalidateTag: (tag: string) => {
    revalidatedTags.push(tag);
    events.push(`revalidate:${tag}`);
  },
  revalidatePath: () => {},
}));

const testUrl = process.env.TEST_DATABASE_URL;
// The service reads `getDb()`; on the test branch it is the test database (never `.env.local`).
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
    for (const table of ["site_pages", "site_footer"]) {
      await probe.query(`select 1 from ${table} limit 1`);
    }
    return undefined;
  } catch {
    return "pages tables missing (run `pnpm db:migrate:test`)";
  } finally {
    await probe.end().catch(() => {});
  }
}

const notReady = await notReadyReason();
if (notReady) {
  const message = `Integration tests need a prepared test branch: ${notReady}`;
  if (process.env.CI) {
    it("[PGS-001] the test database is prepared in CI", () => {
      throw new Error(message);
    });
  } else {
    console.warn(`[skipped] ${message}`);
  }
}

const { getDb } = await import("@/server/db/client");
// The feature entry points register their upload key reference sources and section presence providers; every
// required source must be registered before any object is deleted (PGS-007).
await import("@/features/profile");
await import("@/features/experience");
await import("@/features/projects");
await import("@/features/education");
await import("@/features/tech-stack");
await import("@/features/blog");
await import("@/features/testimonials");
await import("../index");
const service = await import("../server/service");
const { readPageRow, readNotFoundCopy, readFooterRow } = await import("../server/queries");
const { pagesReferencesUploadKey } = await import("../server/key-references");
const { isUploadKeyReferencedAnywhere, REQUIRED_UPLOAD_KEY_SOURCES } =
  await import("@/features/storage");

const conflict = { ok: false, code: "version_conflict" };
const DRAWN_404 = {
  title: "This page wandered off.",
  message: "The link might be broken, or the page may have moved.",
};

const doc = (...paragraphs: string[]) => ({
  type: "doc" as const,
  content: paragraphs.map((text) => ({
    type: "paragraph" as const,
    content: [{ type: "text" as const, text }],
  })),
});

let seq = 0;
/** A fresh processed body image key (`-w1600`). */
function image(): string {
  seq += 1;
  return `uploads/2026/00000000-0000-4000-8000-${String(seq).padStart(12, "0")}-w1600.webp`;
}
const withImage = (src: string, text = "Text") => ({
  type: "doc" as const,
  content: [
    {
      type: "image" as const,
      attrs: { src, alt: "A photo", width: 1600, height: 900, decorative: false },
    },
    { type: "paragraph" as const, content: [{ type: "text" as const, text }] },
  ],
});

const legal = (over: Record<string, unknown> = {}) => ({
  title: "Privacy Policy",
  intro: "How this site handles your information.",
  body: doc("We keep little."),
  visible: true,
  metaTitle: "",
  metaDescription: "",
  indexed: true,
  ...over,
});

async function save(
  key: "about" | "privacy" | "terms" | "not_found",
  value: unknown,
  version: number,
  deps = {},
) {
  const result = await service.savePage(key, value, version, deps);
  if (!result.ok) throw new Error(`save failed: ${result.code}`);
  return result.page;
}

const MISSING_TABLE = () => {
  throw Object.assign(new Error('relation "site_pages" does not exist'), { code: "42P01" });
};

describe.skipIf(Boolean(notReady))("pages data and service", { timeout: 60_000 }, () => {
  const db = getDb();

  beforeEach(async () => {
    await resetTestDb();
    revalidatedTags.length = 0;
    cacheTagCalls.length = 0;
    cacheLifeCalls.length = 0;
    events.length = 0;
  });

  afterAll(async () => {
    await (db.$client as Pool).end().catch(() => {});
  });

  it("[PGS-001] site_pages holds one row per fixed key and site_footer one row with id 1", async () => {
    const columns = await db.execute<{ column_name: string }>(
      sql`select column_name from information_schema.columns where table_name = 'site_pages' order by column_name`,
    );
    expect(columns.rows.map((c) => c.column_name)).toEqual([
      "body",
      "body_text",
      "content_updated_at",
      "created_at",
      "indexed",
      "intro",
      "key",
      "meta_description",
      "meta_title",
      "options",
      "title",
      "updated_at",
      "version",
      "visible",
    ]);
    // The defaults: hidden, in Google, version 0, no content date.
    await db.insert(sitePages).values({ key: "terms" });
    const [row] = await db.select().from(sitePages).where(eq(sitePages.key, "terms"));
    expect(row).toMatchObject({
      title: "",
      intro: "",
      body: null,
      bodyText: "",
      visible: false,
      options: null,
      metaTitle: null,
      metaDescription: null,
      indexed: true,
      contentUpdatedAt: null,
      version: 0,
    });
    // The key is checked and unique.
    await expect(
      db.execute(sql`insert into site_pages (key) values ('contact')`),
    ).rejects.toThrow();
    await expect(db.execute(sql`insert into site_pages (key) values ('terms')`)).rejects.toThrow();
    // A single footer row.
    await db.insert(siteFooter).values({ id: 1 });
    await expect(db.execute(sql`insert into site_footer (id) values (2)`)).rejects.toThrow();
    const [footer] = await db.select().from(siteFooter);
    expect(footer).toMatchObject({
      wordmark: null,
      copyrightHolder: null,
      licenseLabel: null,
      licenseUrl: null,
      version: 0,
    });
  });

  it("[PGS-002] the public page read is tagged pages and returns the allow-listed shape of a public page only", async () => {
    await seed(db);
    await seedSample(db);
    const page = await service.getPublicPage("privacy");
    expect(cacheTagCalls.flat()).toContain("pages");
    expect(page).toEqual({
      key: "privacy",
      title: "Privacy Policy",
      intro: "How this site handles your information.",
      body: SAMPLE_PAGES[1]!.body,
      bodyText: expect.stringContaining("What this page covers"),
      contentUpdatedAt: "2026-11-24T12:00:00.000Z",
      options: null,
      seo: { metaTitle: null, metaDescription: null, indexed: false },
      mediaBaseUrl: null,
    });
    expect(JSON.stringify(page)).not.toMatch(/"version"|"updatedAt"|"createdAt"|"visible"/);
    expect((await service.getPublicPage("about"))?.options).toEqual({
      showExperience: true,
      showEducation: true,
      showStack: true,
    });
  });

  it("[PGS-002] missing rows read as no page, the drawn 404 copy and the footer fallbacks", async () => {
    expect(await service.getPublicPage("about")).toBeNull();
    expect(await service.getNotFoundCopy()).toEqual(DRAWN_404);
    expect(await readFooterRow(db)).toEqual({
      wordmark: null,
      copyrightHolder: null,
      licenseLabel: null,
      licenseUrl: null,
      version: 0,
    });
    // An empty 404 row reads as the drawn copy too; a written field wins.
    await save("not_found", { title: "", intro: "" }, 0);
    expect(await service.getNotFoundCopy()).toEqual(DRAWN_404);
    await save("not_found", { title: "Lost?", intro: "" }, 1);
    expect(await service.getNotFoundCopy()).toEqual({ title: "Lost?", message: DRAWN_404.message });
  });

  it("[PGS-002] missing tables read as the defaults; other errors are rethrown", async () => {
    const missing = {
      select: () => ({ from: () => ({ where: MISSING_TABLE }) }),
    } as unknown as typeof db;
    expect(await readPageRow(missing, "about")).toBeNull();
    expect(await readNotFoundCopy(missing)).toEqual(DRAWN_404);
    expect((await readFooterRow(missing)).version).toBe(0);
    const down = () => {
      throw Object.assign(new Error("connection refused"), { code: "08006" });
    };
    const broken = { select: () => ({ from: () => ({ where: down }) }) } as unknown as typeof db;
    await expect(readPageRow(broken, "about")).rejects.toThrow("connection refused");
  });

  it("[PGS-002] the footer read is tagged pages, profile, homepage-layout and site-settings, expires daily, and reads the sample", async () => {
    await seed(db);
    await seedSample(db);
    const footer = await service.getFooter();
    expect(cacheTagCalls).toContainEqual(["pages", "profile", "homepage-layout", "site-settings"]);
    expect(cacheLifeCalls).toContain("days");
    const [first, ...rest] = SAMPLE_PROFILE.fullName.split(" ");
    expect(footer.wordmark).toEqual([first, rest.join(" ")]);
    expect(footer.copyright).toBe(`© ${new Date().getUTCFullYear()} ${SAMPLE_PROFILE.fullName}.`);
    // The rendered home sections (the sample has roles, projects, education and a stack), then About.
    expect(footer.links.map((l) => l.id)).toEqual(
      expect.arrayContaining(["experience", "projects", "education", "about"]),
    );
    expect(footer.links.at(-1)).toEqual({ id: "about", label: "About", href: "/about" });
    expect(footer.legal).toEqual([
      { id: "privacy", label: "Privacy Policy", href: "/privacy" },
      { id: "terms", label: "Terms", href: "/terms" },
    ]);
  });

  it("[PGS-004] a save upserts the page, bumps the version and is read back after the revalidation", async () => {
    const created = await save("privacy", legal(), 0);
    expect(created).toMatchObject({ version: 1, public: true, status: "published", exists: true });
    expect(revalidatedTags).toEqual(["pages"]);
    expect((await service.getPublicPage("privacy"))?.title).toBe("Privacy Policy");
    revalidatedTags.length = 0;
    const saved = await save("privacy", legal({ title: "Privacy" }), 1);
    expect(saved.version).toBe(2);
    expect(revalidatedTags).toEqual(["pages"]);
    expect((await service.getPublicPage("privacy"))?.title).toBe("Privacy");
    const [row] = await db.select().from(sitePages).where(eq(sitePages.key, "privacy"));
    expect(row!.bodyText).toBe("We keep little.");
  });

  it("[PGS-004] the content date moves only when the title, intro or body change", async () => {
    await save("terms", legal({ title: "Terms" }), 0);
    const first = (await readPageRow(db, "terms"))!.contentUpdatedAt!;
    expect(first).toBeInstanceOf(Date);
    // Visibility, SEO fields and "In Google" keep the date.
    await db
      .update(sitePages)
      .set({ contentUpdatedAt: new Date("2026-01-01T00:00:00Z") })
      .where(eq(sitePages.key, "terms"));
    await save(
      "terms",
      legal({
        title: "Terms",
        metaTitle: "Terms of use",
        metaDescription: "Rules",
        indexed: false,
        visible: false,
      }),
      1,
    );
    expect((await readPageRow(db, "terms"))!.contentUpdatedAt).toEqual(
      new Date("2026-01-01T00:00:00Z"),
    );
    const indexed = await service.setPageIndexed("terms", true, 2);
    expect(indexed.ok).toBe(true);
    expect((await readPageRow(db, "terms"))!.contentUpdatedAt).toEqual(
      new Date("2026-01-01T00:00:00Z"),
    );
    // A body change moves it to now.
    const before = Date.now();
    await save("terms", legal({ title: "Terms", body: doc("New rules.") }), 3);
    expect((await readPageRow(db, "terms"))!.contentUpdatedAt!.getTime()).toBeGreaterThanOrEqual(
      before - 1000,
    );
  });

  it("[PGS-091] the public last-updated date keeps an SEO-only save's date and shows today after a body save", async () => {
    const { lastUpdatedLabel } = await import("../lib/format");
    await save("privacy", legal(), 0);
    await db
      .update(sitePages)
      .set({ contentUpdatedAt: new Date("2026-11-24T12:00:00Z") })
      .where(eq(sitePages.key, "privacy"));
    await save("privacy", legal({ metaDescription: "How data is used.", indexed: false }), 1);
    const kept = await service.getPublicPage("privacy");
    expect(lastUpdatedLabel(kept!.contentUpdatedAt!)).toBe("Last updated · Nov 24, 2026");
    await save("privacy", legal({ body: doc("We keep even less.") }), 2);
    const today = new Date().toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    });
    const moved = await service.getPublicPage("privacy");
    expect(lastUpdatedLabel(moved!.contentUpdatedAt!)).toBe(`Last updated · ${today}`);
  });

  it("[PGS-004] an About save without options keeps the stored section switches", async () => {
    const options = { showExperience: true, showEducation: false, showStack: false };
    await save("about", { ...legal({ title: "About" }), options }, 0);
    await save("about", legal({ title: "About me" }), 1);
    expect((await readPageRow(db, "about"))!.options).toEqual(options);
    expect((await service.getPublicPage("about"))!.options).toEqual(options);
    // A first save without options stores the defaults (all on).
    await save("privacy", legal(), 0);
    await db.delete(sitePages).where(eq(sitePages.key, "about"));
    await save("about", legal({ title: "About" }), 0);
    expect((await readPageRow(db, "about"))!.options).toEqual({
      showExperience: true,
      showEducation: true,
      showStack: true,
    });
  });

  it("[PGS-004] a hidden page that stays hidden revalidates nothing; hiding a public page revalidates", async () => {
    await save("about", legal({ title: "About", visible: false }), 0);
    await save("about", legal({ title: "About me", visible: false }), 1);
    expect(revalidatedTags).toEqual([]);
    await save("about", legal({ title: "About me" }), 2);
    expect(revalidatedTags).toEqual(["pages"]);
    revalidatedTags.length = 0;
    await save("about", legal({ title: "About me", visible: false }), 3);
    expect(revalidatedTags).toEqual(["pages"]);
    expect(await service.getPublicPage("about")).toBeNull();
  });

  it("[PGS-004] a stale version answers version_conflict and writes nothing", async () => {
    await save("privacy", legal(), 0);
    expect(await service.savePage("privacy", legal({ title: "Stale" }), 0)).toEqual(conflict);
    expect(await service.savePage("privacy", legal({ title: "Ahead" }), 5)).toEqual(conflict);
    const row = await readPageRow(db, "privacy");
    expect([row!.title, row!.version]).toEqual(["Privacy Policy", 1]);
    expect(revalidatedTags).toEqual(["pages"]);
    // A first save with a version other than 0 creates nothing.
    expect(await service.savePage("terms", legal(), 1)).toEqual(conflict);
    expect(await readPageRow(db, "terms")).toBeNull();
  });

  it("[PGS-004] the conflict holds against a write that lands between the read and the write", async () => {
    await save("privacy", legal(), 0);
    // Another tab saves after this one read version 1.
    await db
      .update(sitePages)
      .set({ version: 2, title: "Other tab" })
      .where(eq(sitePages.key, "privacy"));
    const { writePage } = await import("../server/queries");
    const { VersionConflictError } = await import("@/server/errors");
    await expect(
      writePage(db, "privacy", { ...legal(), metaTitle: null, metaDescription: null } as never, 1),
    ).rejects.toBeInstanceOf(VersionConflictError);
    expect((await readPageRow(db, "privacy"))!.title).toBe("Other tab");
  });

  it("[PGS-005] the footer save upserts the single row, bumps the version, revalidates pages and refuses a stale version", async () => {
    const empty = { wordmark: "", copyrightHolder: "", licenseLabel: "", licenseUrl: "" };
    const first = await service.saveFooter(
      {
        ...empty,
        copyrightHolder: "Rivera Ltd.",
        licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
      },
      0,
    );
    expect(first).toEqual({
      ok: true,
      footer: {
        wordmark: null,
        copyrightHolder: "Rivera Ltd.",
        licenseLabel: null,
        licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
        version: 1,
      },
    });
    expect(revalidatedTags).toEqual(["pages"]);
    expect((await service.getFooter()).copyright).toMatch(/^© \d{4} Rivera Ltd\.$/);
    revalidatedTags.length = 0;
    expect(await service.saveFooter({ ...empty, copyrightHolder: "Stale" }, 0)).toEqual(conflict);
    expect(revalidatedTags).toEqual([]);
    expect((await readFooterRow(db)).copyrightHolder).toBe("Rivera Ltd.");
    expect(await db.select().from(siteFooter)).toHaveLength(1);
  });

  it("[PGS-006] invalid input answers validation_failed with field paths and writes nothing", async () => {
    const result = await service.savePage("privacy", legal({ body: null, title: "" }), 0);
    expect(result.ok).toBe(false);
    expect(result).toMatchObject({ code: "validation_failed" });
    if (result.ok || result.code !== "validation_failed")
      throw new Error("expected a validation failure");
    expect(result.issues.map((i) => i.path.join(".")).sort()).toEqual(["title", "visible"]);
    const footer = await service.saveFooter(
      { wordmark: "a\nb\nc", copyrightHolder: "", licenseLabel: "", licenseUrl: "ftp://x" },
      0,
    );
    expect(footer).toMatchObject({ ok: false, code: "validation_failed" });
    expect(await db.select().from(sitePages)).toEqual([]);
    expect(await db.select().from(siteFooter)).toEqual([]);
    expect(revalidatedTags).toEqual([]);
  });

  it("[PGS-007] pages is a required reference source: a key a page body holds is protected from every feature's cleanup", async () => {
    expect(REQUIRED_UPLOAD_KEY_SOURCES).toContain("pages");
    const key = image();
    await save("about", legal({ title: "About", body: withImage(key) }), 0);
    expect(await pagesReferencesUploadKey(db, key)).toBe(true);
    expect(await pagesReferencesUploadKey(db, image())).toBe(false);
    expect(await isUploadKeyReferencedAnywhere(db, key)).toBe(true);
    const missing = { select: () => ({ from: MISSING_TABLE }) } as unknown as typeof db;
    expect(await pagesReferencesUploadKey(missing, key)).toBe(false);
    const down = () => {
      throw Object.assign(new Error("connection refused"), { code: "08006" });
    };
    const broken = { select: () => ({ from: down }) } as unknown as typeof db;
    await expect(pagesReferencesUploadKey(broken, key)).rejects.toThrow("connection refused");
  });

  it("[PGS-007] a save that drops an image deletes it after the commit and the revalidation, unless another page holds it", async () => {
    const storage = createFakeStorage();
    const dropped = image();
    const shared = image();
    for (const k of [dropped, shared]) await storage.put(k, new Uint8Array([1]), "image/webp");
    const both = {
      type: "doc" as const,
      content: [...withImage(dropped).content, ...withImage(shared).content],
    };
    await save("privacy", legal({ body: both }), 0, { storage });
    await save("terms", legal({ title: "Terms", body: withImage(shared) }), 0, { storage });
    events.length = 0;
    const realDelete = storage.delete.bind(storage);
    storage.delete = async (k) => {
      events.push(`delete:${k}`);
      return realDelete(k);
    };
    await save("privacy", legal({ body: doc("No images now.") }), 1, { storage });
    expect(events).toEqual(["revalidate:pages", `delete:${dropped}`]);
    expect(await storage.get(dropped)).toBeNull();
    expect(await storage.get(shared)).not.toBeNull();
  });

  it("[PGS-008] the cached read returns nothing for a hidden page or a shown page without its text", async () => {
    await save("terms", legal({ title: "Terms", visible: false }), 0);
    expect(await service.getPublicPage("terms")).toBeNull();
    // Rows the validation would refuse (shown without text) are still not public.
    await db.insert(sitePages).values([
      { key: "privacy", title: "Privacy", visible: true, body: null },
      {
        key: "about",
        title: "About",
        intro: " ",
        visible: true,
        body: { type: "doc", content: [{ type: "paragraph" }] },
      },
    ]);
    expect(await service.getPublicPage("privacy")).toBeNull();
    expect(await service.getPublicPage("about")).toBeNull();
    await db.update(sitePages).set({ intro: "Hi" }).where(eq(sitePages.key, "about"));
    expect((await service.getPublicPage("about"))?.intro).toBe("Hi");
    // The admin still lists them with their status.
    const admin = await service.readAdminPages();
    expect(admin.pages.map((p) => [p.key, p.status])).toEqual([
      ["about", "published"],
      ["privacy", "empty"],
      ["terms", "hidden"],
      ["not_found", "published"],
    ]);
  });

  it("[PGS-008] the proxy's route status read answers missing for a hidden, empty or absent page and pass once public", async () => {
    const { readPageRouteStatus } = await import("../server/route-status");
    expect(await readPageRouteStatus(db, "privacy")).toEqual({ kind: "missing" });
    await save("terms", legal({ title: "Terms", visible: false }), 0);
    expect(await readPageRouteStatus(db, "terms")).toEqual({ kind: "missing" });
    await db
      .insert(sitePages)
      .values({ key: "privacy", title: "Privacy", visible: true, body: null });
    expect(await readPageRouteStatus(db, "privacy")).toEqual({ kind: "missing" });
    await db
      .update(sitePages)
      .set({ body: doc("Text") })
      .where(eq(sitePages.key, "privacy"));
    expect(await readPageRouteStatus(db, "privacy")).toEqual({ kind: "pass" });
    await db.update(sitePages).set({ visible: false }).where(eq(sitePages.key, "privacy"));
    expect(await readPageRouteStatus(db, "privacy")).toEqual({ kind: "missing" });
  });

  it("[PGS-003] the default seed creates no page; the sample pages come only from the sample seed, never over owner pages", async () => {
    await seed(db);
    expect(await db.select().from(sitePages)).toEqual([]);
    expect(await db.select().from(siteFooter)).toEqual([]);
    // An owner-written Terms page survives the sample seed.
    await save("terms", legal({ title: "My terms" }), 0);
    await seedSample(db);
    await seedSample(db);
    const rows = await db.select().from(sitePages);
    expect(rows.map((r) => r.key).sort()).toEqual(["about", "privacy", "terms"]);
    expect(rows.find((r) => r.key === "terms")!.title).toBe("My terms");
    expect(await db.select().from(siteFooter)).toEqual([]);
    const [layout] = await db.select().from(homepageLayout);
    expect(layout).toBeDefined();
  });
});
