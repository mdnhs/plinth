import { eq, sql } from "drizzle-orm";
import { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeStorage } from "@/features/storage/testing";
import {
  education,
  homepageLayout,
  project,
  siteSettings,
  testimonials,
  testimonialsOrder,
} from "@/server/db/schema";
import { seed } from "@/server/db/seed";
import { SAMPLE_TESTIMONIALS, seedSample } from "@/server/db/seed-sample";
import { resetTestDb } from "@/server/db/test-helpers";
import { testDbNotReadyReason } from "@/server/db/test-ready";
import type { TestimonialInput } from "../schemas/testimonials";

/** Every revalidation and object delete in order, so a test can prove cleanup runs after the revalidation. */
const events: string[] = [];
const revalidatedTags: string[] = [];
const cacheTagCalls: string[][] = [];
vi.mock("next/cache", () => ({
  cacheTag: (...tags: string[]) => {
    cacheTagCalls.push(tags);
  },
  cacheLife: () => {},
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
    await probe.query("select 1 from testimonials limit 1");
    await probe.query("select 1 from testimonials_order limit 1");
    return undefined;
  } catch {
    return "testimonials tables missing (run `pnpm db:migrate:test`)";
  } finally {
    await probe.end().catch(() => {});
  }
}

const notReady = await notReadyReason();
if (notReady) {
  const message = `Integration tests need a prepared test branch: ${notReady}`;
  if (process.env.CI) {
    it("[TST-001] the test database is prepared in CI", () => {
      throw new Error(message);
    });
  } else {
    console.warn(`[skipped] ${message}`);
  }
}

const { getDb } = await import("@/server/db/client");
// The feature entry points register their upload key reference sources; every required one must be registered
// before any object is deleted (TST-013).
await import("@/features/profile");
await import("@/features/experience");
await import("@/features/projects");
const educationFeature = await import("@/features/education");
await import("@/features/tech-stack");
await import("@/features/pages");
await import("@/features/blog");
await import("../index");
const service = await import("../server/service");
const { readVisibleTestimonials, writeTestimonial, TestimonialMissingError } =
  await import("../server/queries");
const { VersionConflictError } = await import("@/server/errors");
const { testimonialsReferenceUploadKey } = await import("../server/key-references");
const {
  isUploadKeyReferencedAnywhere,
  REQUIRED_UPLOAD_KEY_SOURCES,
  registerUploadKeyReferenceSource,
} = await import("@/features/storage");

let seq = 0;
/** A fresh processed photo key (`-w256`) and its `-w128` sibling. */
function photo(): { key: string; small: string } {
  seq += 1;
  const base = `uploads/2026/00000000-0000-4000-8000-${String(seq).padStart(12, "0")}`;
  return { key: `${base}-w256.webp`, small: `${base}-w128.webp` };
}

function item(overrides: Partial<TestimonialInput> = {}): TestimonialInput {
  return {
    quote: "Reliable, clear in code review, and quick to pick up new tools.",
    authorName: "Pablo Ortiz",
    authorRole: "Product Owner",
    company: "Basketly",
    initials: "",
    avatarKey: null,
    visible: true,
    ...overrides,
  };
}

async function create(overrides: Partial<TestimonialInput> = {}) {
  const result = await service.createTestimonial(item(overrides));
  if (!result.ok) throw new Error(`create failed: ${result.code}`);
  return result.testimonial;
}

const MISSING_TABLE = () => {
  throw Object.assign(new Error('relation "testimonials" does not exist'), { code: "42P01" });
};

const UNKNOWN_ID = "00000000-0000-4000-8000-000000000000";

describe.skipIf(Boolean(notReady))("testimonials data and service", { timeout: 60_000 }, () => {
  const db = getDb();

  beforeEach(async () => {
    await resetTestDb();
    revalidatedTags.length = 0;
    cacheTagCalls.length = 0;
    events.length = 0;
  });

  afterAll(async () => {
    await (db.$client as Pool).end().catch(() => {});
  });

  it("[TST-001] the table holds one testimonial per row with an index on (visible, position) and a single order row", async () => {
    const { key, small } = photo();
    const created = await create({ avatarKey: key, initials: "PO" });
    const [row] = await db.select().from(testimonials).where(eq(testimonials.id, created.id));
    expect(row).toMatchObject({
      quote: "Reliable, clear in code review, and quick to pick up new tools.",
      authorName: "Pablo Ortiz",
      authorRole: "Product Owner",
      company: "Basketly",
      initials: "PO",
      avatarKey: key,
      avatarVariants: [
        { key: small, width: 128, height: 128 },
        { key, width: 256, height: 256 },
      ],
      visible: true,
      position: 0,
      version: 1,
    });
    expect(row!.createdAt).toBeInstanceOf(Date);
    expect(row!.updatedAt).toBeInstanceOf(Date);
    // Role, company and initials may be empty; the defaults are "".
    await db.execute(sql`insert into testimonials (quote, author_name) values ('q', 'n')`);
    const [bare] = await db.select().from(testimonials).where(eq(testimonials.authorName, "n"));
    expect([bare!.authorRole, bare!.company, bare!.initials, bare!.avatarKey]).toEqual([
      "",
      "",
      "",
      null,
    ]);
    const [order] = await db.select().from(testimonialsOrder);
    expect(order).toMatchObject({ id: 1, version: 1 });
    await expect(
      db.execute(sql`insert into testimonials_order (id, version) values (2, 1)`),
    ).rejects.toThrow();
    const indexes = await db.execute<{ indexdef: string }>(
      sql`select indexdef from pg_indexes where tablename = 'testimonials' and indexname = 'testimonials_visible_position_idx'`,
    );
    expect(indexes.rows[0]?.indexdef).toContain('(visible, "position")');
    const columns = await db.execute<{ column_name: string }>(
      sql`select column_name from information_schema.columns where table_name = 'testimonials'`,
    );
    expect(columns.rows.map((c) => c.column_name).sort()).toEqual(
      [
        "id",
        "quote",
        "author_name",
        "author_role",
        "company",
        "initials",
        "avatar_key",
        "avatar_variants",
        "visible",
        "position",
        "version",
        "created_at",
        "updated_at",
      ].sort(),
    );
  });

  it("[TST-002] the public read is tagged testimonials and returns the visible rows in order as the public view", async () => {
    await seed(db);
    await db
      .update(siteSettings)
      .set({ storagePublicBaseUrl: "https://cdn.example.test" })
      .where(eq(siteSettings.id, 1));
    expect(await service.getVisibleTestimonials()).toEqual([]);
    expect(cacheTagCalls.flat()).toContain("testimonials");
    const { key, small } = photo();
    await create({ authorName: "Hana Sato", avatarKey: key, authorRole: "", company: "" });
    await create({ authorName: "Hidden Person", visible: false });
    await create({ authorName: "Teammate name", initials: "PD", company: "" });
    const list = await service.getVisibleTestimonials();
    expect(list).toEqual([
      {
        quote: "Reliable, clear in code review, and quick to pick up new tools.",
        name: "Teammate name",
        role: "Product Owner",
        company: "",
        roleLine: "Product Owner",
        initials: "PD",
        avatar: null,
      },
      {
        quote: "Reliable, clear in code review, and quick to pick up new tools.",
        name: "Hana Sato",
        role: "",
        company: "",
        roleLine: "",
        initials: "HS",
        avatar: {
          url: `https://cdn.example.test/${small}`,
          url2x: `https://cdn.example.test/${key}`,
        },
      },
    ]);
    const json = JSON.stringify(list);
    for (const forbidden of [
      '"id"',
      "version",
      "updatedAt",
      "avatarKey",
      "position",
      "visible",
      "avatarVariants",
    ]) {
      expect(json).not.toContain(forbidden);
    }
  });

  it("[TST-002] the public read returns an empty list when the table is missing", async () => {
    const missing = { select: MISSING_TABLE } as unknown as typeof db;
    expect(await readVisibleTestimonials(missing)).toEqual([]);
  });

  it("[TST-002] the public read and the reference source rethrow any error other than a missing table", async () => {
    const down = () => {
      throw Object.assign(new Error("connection refused"), { code: "08006" });
    };
    const broken = { select: down } as unknown as typeof db;
    await expect(readVisibleTestimonials(broken)).rejects.toThrow("connection refused");
    const brokenFrom = { select: () => ({ from: down }) } as unknown as typeof db;
    await expect(testimonialsReferenceUploadKey(brokenFrom, "k")).rejects.toThrow(
      "connection refused",
    );
  });

  it("[TST-002] the default seed creates no testimonials; the sample and its section text come only from the sample seed", async () => {
    await seed(db);
    expect(await db.select().from(testimonials)).toEqual([]);
    await seedSample(db);
    const rows = await db.select().from(testimonials).orderBy(testimonials.position);
    expect(rows.map((r) => [r.authorName, r.position, r.visible])).toEqual([
      ["Hana Sato", 0, true],
      ["Priya Desai", 1, true],
      ["Pablo Ortiz", 2, true],
    ]);
    expect(rows.map((r) => r.quote)).toEqual(SAMPLE_TESTIMONIALS.map((t) => t.quote));
    expect((await service.getVisibleTestimonials()).map((t) => [t.initials, t.roleLine])).toEqual([
      ["HS", "Engineering Lead · Halcyon"],
      ["PD", "Product Designer · Kestrel Labs"],
      ["PO", "Product Owner · Basketly"],
    ]);
    const [layout] = await db.select().from(homepageLayout);
    expect(layout!.sections.find((s) => s.type === "testimonials")).toEqual({
      type: "testimonials",
      visible: true,
      title: "Testimonials",
      intro: "What teammates and clients say about working with me.",
    });
    // Idempotent.
    await seedSample(db);
    expect(await db.select().from(testimonials)).toHaveLength(3);
  });

  it("[TST-002] the sample seed appends the testimonials entry with its text to a layout stored before the type existed", async () => {
    await seed(db);
    const [stored] = await db.select().from(homepageLayout);
    // A six-type layout as saved before Testimonials (TST-026), with an owner-set Tech stack title.
    const sixTypes = stored!.sections
      .filter((s) => s.type !== "testimonials")
      .map((s) => (s.type === "stack" ? { ...s, title: "My tools" } : s));
    await db.update(homepageLayout).set({ sections: sixTypes });
    const [before] = await db.select().from(homepageLayout);
    await seedSample(db);
    const [after] = await db.select().from(homepageLayout);
    expect(after!.sections.map((s) => s.type)).toEqual([
      ...sixTypes.map((s) => s.type),
      "testimonials",
    ]);
    expect(after!.sections.at(-1)).toEqual({
      type: "testimonials",
      visible: true,
      title: "Testimonials",
      intro: "What teammates and clients say about working with me.",
    });
    // The owner-set title stays; one layout write.
    expect(after!.sections.find((s) => s.type === "stack")?.title).toBe("My tools");
    expect(after!.version).toBe(before!.version + 1);
    // Idempotent.
    await seedSample(db);
    const [again] = await db.select().from(homepageLayout);
    expect(again!.version).toBe(after!.version);
    expect(again!.sections).toEqual(after!.sections);
  });

  it("[TST-002] the sample seed skips testimonials on a database without the table and seeds the rest", async () => {
    const missingTestimonials = new Proxy(db, {
      get(target, prop, receiver) {
        if (prop === "select") {
          return (...args: Parameters<typeof db.select>) => {
            const builder = target.select(...args);
            const from = builder.from.bind(builder);
            return Object.assign(builder, {
              from: (table: unknown) => {
                if (table === testimonials) {
                  throw new Error("Failed query", {
                    cause: Object.assign(new Error('relation "testimonials" does not exist'), {
                      code: "42P01",
                    }),
                  });
                }
                return from(table as Parameters<typeof from>[0]);
              },
            });
          };
        }
        const value = Reflect.get(target, prop, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await seedSample(missingTestimonials);
    expect(warn).toHaveBeenCalledWith(
      "sample testimonials skipped: the testimonials table is missing (run the migrations)",
    );
    warn.mockRestore();
    expect(await db.select().from(testimonials)).toEqual([]);
    expect((await db.select().from(project)).length).toBeGreaterThan(0);
    expect((await db.select().from(education)).length).toBeGreaterThan(0);
  });

  it("[TST-003] create inserts at the top with version 1, bumps the order version and revalidates a visible testimonial", async () => {
    const first = await create({ authorName: "First" });
    expect(revalidatedTags).toEqual(["testimonials"]);
    const before = await service.readAdminTestimonials();
    revalidatedTags.length = 0;
    const second = await service.createTestimonial(item({ authorName: "Second" }));
    expect(second.ok && second.testimonial).toMatchObject({
      authorName: "Second",
      version: 1,
      position: 0,
    });
    expect(second.ok && second.orderVersion).toBe(before.orderVersion + 1);
    expect(revalidatedTags).toEqual(["testimonials"]);
    const after = await service.readAdminTestimonials();
    expect(after.items.map((i) => [i.authorName, i.position])).toEqual([
      ["Second", 0],
      ["First", 1],
    ]);
    expect(after.orderVersion).toBe(before.orderVersion + 1);
    expect(first.version).toBe(1);
  });

  it("[TST-003] creating a hidden testimonial changes nothing public and revalidates nothing", async () => {
    const hidden = await create({ visible: false });
    expect(hidden.visible).toBe(false);
    expect(revalidatedTags).toEqual([]);
    expect((await service.readAdminTestimonials()).orderVersion).toBe(1);
  });

  it("[TST-003] an invalid testimonial answers validation_failed with field paths and writes nothing", async () => {
    const result = await service.createTestimonial({ ...item(), quote: " ", authorName: "" });
    expect(result).toMatchObject({ ok: false, code: "validation_failed" });
    const paths =
      !result.ok && result.code === "validation_failed"
        ? result.issues.map((i) => i.path.join("."))
        : [];
    expect(paths.sort()).toEqual(["authorName", "quote"]);
    expect(await db.select().from(testimonials)).toEqual([]);
    expect(revalidatedTags).toEqual([]);
  });

  it("[TST-004] save writes the columns, bumps the version, revalidates before answering and the public read sees it", async () => {
    const created = await create();
    expect((await service.getVisibleTestimonials())[0]?.name).toBe("Pablo Ortiz");
    revalidatedTags.length = 0;
    const saved = await service.saveTestimonial(
      created.id,
      item({ authorName: "Priya Desai", company: "", quote: "Changed quote." }),
      created.version,
    );
    expect(saved.ok && saved.testimonial).toMatchObject({
      id: created.id,
      authorName: "Priya Desai",
      company: "",
      quote: "Changed quote.",
      version: created.version + 1,
    });
    expect(revalidatedTags).toEqual(["testimonials"]);
    expect(
      (await service.getVisibleTestimonials()).map((t) => [t.name, t.quote, t.roleLine]),
    ).toEqual([["Priya Desai", "Changed quote.", "Product Owner"]]);
  });

  it("[TST-004] a save of a hidden testimonial that stays hidden does not revalidate; hiding a shown one does", async () => {
    const hidden = await create({ visible: false });
    const saved = await service.saveTestimonial(
      hidden.id,
      item({ authorName: "Still hidden", visible: false }),
      hidden.version,
    );
    expect(saved.ok).toBe(true);
    expect(revalidatedTags).toEqual([]);

    const shown = await create({ authorName: "Shown" });
    revalidatedTags.length = 0;
    const hiding = await service.saveTestimonial(
      shown.id,
      item({ authorName: "Shown", visible: false }),
      shown.version,
    );
    expect(hiding.ok).toBe(true);
    expect(revalidatedTags).toEqual(["testimonials"]);
    expect(await service.getVisibleTestimonials()).toEqual([]);
  });

  it("[TST-004] a stale save answers version_conflict and writes nothing; an unknown id answers not_found", async () => {
    const created = await create();
    revalidatedTags.length = 0;
    const stale = await service.saveTestimonial(
      created.id,
      item({ authorName: "Lost" }),
      created.version + 1,
    );
    expect(stale).toEqual({ ok: false, code: "version_conflict" });
    const [row] = await db.select().from(testimonials).where(eq(testimonials.id, created.id));
    expect([row!.authorName, row!.version, row!.updatedAt.toISOString()]).toEqual([
      "Pablo Ortiz",
      1,
      created.updatedAt,
    ]);
    expect(revalidatedTags).toEqual([]);
    expect(await service.saveTestimonial(UNKNOWN_ID, item(), 1)).toEqual({
      ok: false,
      code: "not_found",
    });
    const invalid = await service.saveTestimonial(
      created.id,
      { ...item(), initials: "ABCD" },
      created.version,
    );
    expect(invalid).toMatchObject({
      ok: false,
      code: "validation_failed",
      issues: [{ path: ["initials"] }],
    });
  });

  it("[TST-004] the conditional update writes nothing for a stale version, so of two racing saves only one lands", async () => {
    const created = await create();
    await expect(
      writeTestimonial(db, created.id, item({ authorName: "Stale write" }), created.version + 1),
    ).rejects.toBeInstanceOf(VersionConflictError);
    await expect(writeTestimonial(db, UNKNOWN_ID, item(), 1)).rejects.toBeInstanceOf(
      TestimonialMissingError,
    );
    const results = await Promise.allSettled([
      writeTestimonial(db, created.id, item({ authorName: "First racer" }), created.version),
      writeTestimonial(db, created.id, item({ authorName: "Second racer" }), created.version),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.filter((r) => r.status === "rejected");
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(VersionConflictError);
    const [row] = await db.select().from(testimonials).where(eq(testimonials.id, created.id));
    expect(row!.version).toBe(created.version + 1);
    expect(["First racer", "Second racer"]).toContain(row!.authorName);
  });

  it("[TST-005] delete removes the row, compacts positions, answers the bumped order version and revalidates a visible one", async () => {
    const c = await create({ authorName: "C" });
    const b = await create({ authorName: "B", visible: false });
    const a = await create({ authorName: "A" });
    const before = await service.readAdminTestimonials();
    revalidatedTags.length = 0;
    expect(await service.deleteTestimonial(b.id, b.version)).toEqual({
      ok: true,
      orderVersion: before.orderVersion + 1,
    });
    // B was hidden: nothing public changed.
    expect(revalidatedTags).toEqual([]);
    const middle = await service.readAdminTestimonials();
    expect(middle.items.map((i) => [i.authorName, i.position])).toEqual([
      ["A", 0],
      ["C", 1],
    ]);
    expect(middle.orderVersion).toBe(before.orderVersion + 1);
    expect(await service.deleteTestimonial(a.id, a.version)).toEqual({
      ok: true,
      orderVersion: before.orderVersion + 2,
    });
    expect(revalidatedTags).toEqual(["testimonials"]);
    expect(
      (await service.readAdminTestimonials()).items.map((i) => [i.authorName, i.position]),
    ).toEqual([["C", 0]]);
    // The answered order version is the one a following reorder must send.
    expect(await service.reorderTestimonials([c.id], before.orderVersion + 2)).toEqual({
      ok: true,
      orderVersion: before.orderVersion + 3,
    });
  });

  it("[TST-005] a stale delete answers version_conflict and deletes nothing; an unknown id answers not_found", async () => {
    const created = await create();
    const { orderVersion } = await service.readAdminTestimonials();
    revalidatedTags.length = 0;
    expect(await service.deleteTestimonial(created.id, created.version + 1)).toEqual({
      ok: false,
      code: "version_conflict",
    });
    expect(await db.select().from(testimonials)).toHaveLength(1);
    expect((await service.readAdminTestimonials()).orderVersion).toBe(orderVersion);
    expect(revalidatedTags).toEqual([]);
    expect(await service.deleteTestimonial(UNKNOWN_ID, 1)).toEqual({
      ok: false,
      code: "not_found",
    });
  });

  it("[TST-006] the normalised quote and trimmed fields are what is stored; any script is stored as typed", async () => {
    const created = await create({
      quote: "  কাজটা\n\nদারুণ   ছিল।\t😀  ",
      authorName: "  রাফি করিম ",
      authorRole: " ডিজাইনার ",
      company: "  ",
      initials: " রা ",
    } as Partial<TestimonialInput>);
    const [row] = await db.select().from(testimonials).where(eq(testimonials.id, created.id));
    expect([row!.quote, row!.authorName, row!.authorRole, row!.company, row!.initials]).toEqual([
      "কাজটা দারুণ ছিল। 😀",
      "রাফি করিম",
      "ডিজাইনার",
      "",
      "রা",
    ]);
    const long = "ক".repeat(400);
    const saved = await service.saveTestimonial(created.id, item({ quote: long }), 1);
    expect(saved.ok && saved.testimonial.quote).toBe(long);
    const refused = await service.saveTestimonial(created.id, item({ quote: `${long}ক` }), 2);
    expect(refused).toMatchObject({ code: "validation_failed", issues: [{ path: ["quote"] }] });
  });

  it("[TST-007] reorder rewrites positions, bumps the order version and revalidates", async () => {
    const c = await create({ authorName: "C" });
    const b = await create({ authorName: "B" });
    const a = await create({ authorName: "A" });
    const before = await service.readAdminTestimonials();
    revalidatedTags.length = 0;
    const result = await service.reorderTestimonials([c.id, a.id, b.id], before.orderVersion);
    expect(result).toEqual({ ok: true, orderVersion: before.orderVersion + 1 });
    expect(revalidatedTags).toEqual(["testimonials"]);
    expect((await service.readAdminTestimonials()).items.map((i) => i.authorName)).toEqual([
      "C",
      "A",
      "B",
    ]);
    const [order] = await db.select().from(testimonialsOrder);
    expect(order!.version).toBe(before.orderVersion + 1);
    expect((await service.getVisibleTestimonials()).map((t) => t.name)).toEqual(["C", "A", "B"]);
  });

  it("[TST-007] a stale order version or each mismatched id set answers 409 and changes nothing", async () => {
    const b = await create({ authorName: "B" });
    const a = await create({ authorName: "A" });
    const foreign = await educationFeature.createEducation({
      type: "degree",
      degree: "BSc",
      institution: "Westbrook",
      location: "",
      startYear: 2019,
      endYear: 2023,
      result: "",
      logoKey: null,
      visible: false,
    });
    if (!foreign.ok) throw new Error("education create failed");
    const { orderVersion } = await service.readAdminTestimonials();
    revalidatedTags.length = 0;
    const mismatch = { ok: false, code: "order_mismatch" };
    expect(await service.reorderTestimonials([b.id, a.id], orderVersion - 1)).toEqual({
      ok: false,
      code: "version_conflict",
    });
    // Missing, extra, repeated and foreign ids.
    expect(await service.reorderTestimonials([b.id], orderVersion)).toEqual(mismatch);
    expect(await service.reorderTestimonials([b.id, a.id, UNKNOWN_ID], orderVersion)).toEqual(
      mismatch,
    );
    expect(await service.reorderTestimonials([b.id, a.id, a.id], orderVersion)).toEqual(mismatch);
    expect(await service.reorderTestimonials([b.id, b.id], orderVersion)).toEqual(mismatch);
    expect(await service.reorderTestimonials([b.id, foreign.entry.id], orderVersion)).toEqual(
      mismatch,
    );
    expect(revalidatedTags).toEqual([]);
    const after = await service.readAdminTestimonials();
    expect(after.items.map((i) => i.id)).toEqual([a.id, b.id]);
    expect(after.orderVersion).toBe(orderVersion);
  });

  it("[TST-007] only a save moves updated_at: a reorder, a create shift and a delete compaction leave it as it was", async () => {
    const stamps = async () =>
      new Map(
        (
          await db.select({ id: testimonials.id, at: testimonials.updatedAt }).from(testimonials)
        ).map((r) => [r.id, r.at.getTime()]),
      );
    const a = await create({ authorName: "A" });
    const b = await create({ authorName: "B" });
    const c = await create({ authorName: "C" });
    const created = await stamps();

    const saved = await service.saveTestimonial(b.id, item({ authorName: "B2" }), b.version);
    expect(saved.ok).toBe(true);
    const afterSave = await stamps();
    expect(afterSave.get(b.id)!).toBeGreaterThan(created.get(b.id)!);
    expect([afterSave.get(a.id), afterSave.get(c.id)]).toEqual([
      created.get(a.id),
      created.get(c.id),
    ]);

    // A reorder rewrites every position but saves no row.
    const list = await service.readAdminTestimonials();
    const reordered = await service.reorderTestimonials([a.id, b.id, c.id], list.orderVersion);
    expect(reordered.ok).toBe(true);
    expect(await stamps()).toEqual(afterSave);

    // A create shifts the others down; a delete closes the gap: neither saves them.
    const d = await create({ authorName: "D" });
    const afterCreate = await stamps();
    afterCreate.delete(d.id);
    expect(afterCreate).toEqual(afterSave);
    const removed = await service.deleteTestimonial(a.id, a.version);
    expect(removed.ok).toBe(true);
    const afterDelete = await stamps();
    expect([afterDelete.get(b.id), afterDelete.get(c.id)]).toEqual([
      afterSave.get(b.id),
      afterSave.get(c.id),
    ]);
  });

  it("[TST-008] a hidden testimonial never reaches the cached public read", async () => {
    await create({ authorName: "Secret Hidden", quote: "Secret hidden quote.", visible: false });
    await create({ authorName: "Shown" });
    const list = await service.getVisibleTestimonials();
    expect(list.map((t) => t.name)).toEqual(["Shown"]);
    expect(JSON.stringify(list)).not.toContain("Secret");
  });

  it("[TST-013] testimonials is a required reference source; a missing table holds no keys", async () => {
    expect(REQUIRED_UPLOAD_KEY_SOURCES).toContain("testimonials");
    const { key, small } = photo();
    await create({ avatarKey: key });
    expect(await testimonialsReferenceUploadKey(db, key)).toBe(true);
    expect(await testimonialsReferenceUploadKey(db, small)).toBe(true);
    expect(await testimonialsReferenceUploadKey(db, "uploads/2026/other-w256.webp")).toBe(false);
    expect(await isUploadKeyReferencedAnywhere(db, small)).toBe(true);
    const missing = { select: () => ({ from: MISSING_TABLE }) } as unknown as typeof db;
    expect(await testimonialsReferenceUploadKey(missing, key)).toBe(false);
    // Without the registered testimonials source nothing may be deleted.
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    registerUploadKeyReferenceSource("testimonials", null);
    expect(await isUploadKeyReferencedAnywhere(db, "uploads/2026/free-w256.webp")).toBe(true);
    registerUploadKeyReferenceSource("testimonials", testimonialsReferenceUploadKey);
    log.mockRestore();
    expect(await isUploadKeyReferencedAnywhere(db, "uploads/2026/free-w256.webp")).toBe(false);
  });

  it("[TST-013] a save replacing the photo deletes the old photo objects after the commit and the revalidation", async () => {
    const storage = createFakeStorage();
    const old = photo();
    const next = photo();
    for (const k of [old.key, old.small, next.key, next.small])
      await storage.put(k, new Uint8Array([1]), "image/webp");
    const created = await create({ avatarKey: old.key });
    events.length = 0;
    const realDelete = storage.delete.bind(storage);
    storage.delete = async (k) => {
      // The row already holds the new photo when the old objects go.
      const [row] = await db
        .select({ avatarKey: testimonials.avatarKey })
        .from(testimonials)
        .where(eq(testimonials.id, created.id));
      events.push(`delete:${k}:${row?.avatarKey === next.key ? "committed" : "uncommitted"}`);
      return realDelete(k);
    };
    const saved = await service.saveTestimonial(
      created.id,
      item({ avatarKey: next.key }),
      created.version,
      { storage },
    );
    expect(saved.ok).toBe(true);
    expect(await storage.get(old.key)).toBeNull();
    expect(await storage.get(old.small)).toBeNull();
    expect(await storage.get(next.key)).not.toBeNull();
    expect(await storage.get(next.small)).not.toBeNull();
    expect(events[0]).toBe("revalidate:testimonials");
    expect(events.slice(1).sort()).toEqual(
      [`delete:${old.key}:committed`, `delete:${old.small}:committed`].sort(),
    );
  });

  it("[TST-013] removing the photo of a hidden testimonial deletes its objects without a revalidation", async () => {
    const storage = createFakeStorage();
    const own = photo();
    for (const k of [own.key, own.small]) await storage.put(k, new Uint8Array([1]), "image/webp");
    const created = await create({ avatarKey: own.key, visible: false });
    await service.saveTestimonial(
      created.id,
      item({ avatarKey: null, visible: false }),
      created.version,
      { storage },
    );
    expect(revalidatedTags).toEqual([]);
    expect(storage.objects.size).toBe(0);
  });

  it("[TST-013] delete removes the photo after the revalidation, except keys another testimonial or an education entry stores", async () => {
    const storage = createFakeStorage();
    const own = photo();
    const sharedWithTestimonial = photo();
    const sharedWithEducation = photo();
    for (const p of [own, sharedWithTestimonial, sharedWithEducation]) {
      for (const k of [p.key, p.small]) await storage.put(k, new Uint8Array([1]), "image/webp");
    }
    const target = await create({ avatarKey: own.key });
    await create({ authorName: "Other", avatarKey: sharedWithTestimonial.key });
    const entry = await educationFeature.createEducation({
      type: "degree",
      degree: "BSc",
      institution: "Westbrook",
      location: "",
      startYear: 2019,
      endYear: 2023,
      result: "",
      logoKey: sharedWithEducation.key,
      visible: true,
    });
    expect(entry.ok).toBe(true);
    // The target also holds keys another testimonial and an education entry store.
    await db
      .update(testimonials)
      .set({
        avatarVariants: [
          { key: own.small, width: 128, height: 128 },
          { key: own.key, width: 256, height: 256 },
          { key: sharedWithTestimonial.small, width: 128, height: 128 },
          { key: sharedWithEducation.small, width: 128, height: 128 },
        ],
      })
      .where(eq(testimonials.id, target.id));
    events.length = 0;
    const realDelete = storage.delete.bind(storage);
    storage.delete = async (k) => {
      events.push(`delete:${k}`);
      return realDelete(k);
    };
    const deleted = await service.deleteTestimonial(target.id, target.version, { storage });
    expect(deleted.ok).toBe(true);
    expect(events[0]).toBe("revalidate:testimonials");
    expect(events.slice(1).sort()).toEqual([`delete:${own.key}`, `delete:${own.small}`].sort());
    expect(await storage.get(sharedWithTestimonial.small)).not.toBeNull();
    expect(await storage.get(sharedWithEducation.small)).not.toBeNull();
  });

  it("[TST-013] another feature's cleanup never deletes a photo a testimonial holds", async () => {
    const storage = createFakeStorage();
    const shared = photo();
    await storage.put(shared.key, new Uint8Array([1]), "image/webp");
    await create({ avatarKey: shared.key });
    const entry = await educationFeature.createEducation({
      type: "degree",
      degree: "BSc",
      institution: "Westbrook",
      location: "",
      startYear: 2019,
      endYear: 2023,
      result: "",
      logoKey: shared.key,
      visible: true,
    });
    if (!entry.ok) throw new Error("education create failed");
    await educationFeature.deleteEducation(entry.entry.id, entry.entry.version, { storage });
    expect(await storage.get(shared.key)).not.toBeNull();
    // Once no testimonial stores it, the same cleanup deletes it.
    await db.delete(testimonials);
    const again = await educationFeature.createEducation({
      type: "degree",
      degree: "BSc",
      institution: "Westbrook",
      location: "",
      startYear: 2019,
      endYear: 2023,
      result: "",
      logoKey: shared.key,
      visible: true,
    });
    if (!again.ok) throw new Error("education create failed");
    await educationFeature.deleteEducation(again.entry.id, again.entry.version, { storage });
    expect(await storage.get(shared.key)).toBeNull();
  });

  it("[TST-013] cleanup is best effort: a failing lookup, a failing delete or unavailable storage keeps the objects and the write succeeds", async () => {
    const storage = createFakeStorage();
    const own = photo();
    await storage.put(own.key, new Uint8Array([1]), "image/webp");
    const created = await create({ avatarKey: own.key });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const saved = await service.saveTestimonial(
      created.id,
      item({ avatarKey: null }),
      created.version,
      {
        storage,
        isReferenced: async () => {
          throw new Error("db down");
        },
      },
    );
    expect(saved.ok && saved.testimonial.avatarKey).toBeNull();
    expect(await storage.get(own.key)).not.toBeNull();

    const second = await create({ authorName: "Second", avatarKey: own.key });
    const failingDelete = createFakeStorage();
    await failingDelete.put(own.key, new Uint8Array([1]), "image/webp");
    failingDelete.delete = async () => {
      throw new Error("r2 down");
    };
    const removedPhoto = await service.saveTestimonial(
      second.id,
      item({ authorName: "Second", avatarKey: null }),
      second.version,
      { storage: failingDelete },
    );
    expect(removedPhoto.ok).toBe(true);
    expect(await failingDelete.get(own.key)).not.toBeNull();

    const third = await create({ authorName: "Third", avatarKey: own.key });
    const deleted = await service.deleteTestimonial(third.id, third.version, {
      getStorage: async () => {
        throw new Error("storage not configured");
      },
    });
    log.mockRestore();
    expect(deleted).toEqual({ ok: true, orderVersion: expect.any(Number) });
    expect(await service.readAdminTestimonial(third.id)).toBeNull();
    expect(await storage.get(own.key)).not.toBeNull();
  });
});
