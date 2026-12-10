import { eq, sql } from "drizzle-orm";
import { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeStorage } from "@/features/storage/testing";
import { education, educationOrder, project, siteSettings } from "@/server/db/schema";
import { seed } from "@/server/db/seed";
import { SAMPLE_EDUCATION, seedSample } from "@/server/db/seed-sample";
import { resetTestDb } from "@/server/db/test-helpers";
import { testDbNotReadyReason } from "@/server/db/test-ready";
import type { EducationInput } from "../schemas/education";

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
    await probe.query("select 1 from education limit 1");
    await probe.query("select 1 from education_order limit 1");
    return undefined;
  } catch {
    return "education tables missing (run `pnpm db:migrate:test`)";
  } finally {
    await probe.end().catch(() => {});
  }
}

const notReady = await notReadyReason();
if (notReady) {
  const message = `Integration tests need a prepared test branch: ${notReady}`;
  if (process.env.CI) {
    it("[EDU-001] the test database is prepared in CI", () => {
      throw new Error(message);
    });
  } else {
    console.warn(`[skipped] ${message}`);
  }
}

const { getDb } = await import("@/server/db/client");
// The feature entry points register their upload key reference sources; every required one must be registered
// before any object is deleted (EDU-013).
await import("@/features/profile");
const experienceFeature = await import("@/features/experience");
const projectsFeature = await import("@/features/projects");
await import("@/features/tech-stack");
await import("@/features/pages");
await import("@/features/blog");
await import("@/features/testimonials");
await import("../index");
const service = await import("../server/service");
const { readVisibleEducation, writeEducation, EducationMissingError } =
  await import("../server/queries");
const { VersionConflictError } = await import("@/server/errors");
const { educationReferencesUploadKey } = await import("../server/key-references");
const {
  isUploadKeyReferencedAnywhere,
  REQUIRED_UPLOAD_KEY_SOURCES,
  registerUploadKeyReferenceSource,
} = await import("@/features/storage");

let seq = 0;
/** A fresh processed logo key (`-w256`) and its `-w128` sibling. */
function logo(): { key: string; small: string } {
  seq += 1;
  const base = `uploads/2026/00000000-0000-4000-8000-${String(seq).padStart(12, "0")}`;
  return { key: `${base}-w256.webp`, small: `${base}-w128.webp` };
}

function entry(overrides: Partial<EducationInput> = {}): EducationInput {
  return {
    type: "degree",
    degree: "BSc in Computer Science and Engineering",
    institution: "Westbrook Institute of Technology",
    location: "Lisbon, Portugal",
    startYear: 2019,
    endYear: 2023,
    result: "CGPA 3.50 / 4.00",
    logoKey: null,
    visible: true,
    ...overrides,
  };
}

async function create(overrides: Partial<EducationInput> = {}) {
  const result = await service.createEducation(entry(overrides));
  if (!result.ok) throw new Error(`create failed: ${result.code}`);
  return result.entry;
}

const MISSING_TABLE = () => {
  throw Object.assign(new Error('relation "education" does not exist'), { code: "42P01" });
};

describe.skipIf(Boolean(notReady))("education data and service", { timeout: 60_000 }, () => {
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

  it("[EDU-001] the table holds one entry per row with a type check, an index on (visible, position) and a single order row", async () => {
    const { key, small } = logo();
    const created = await create({ logoKey: key });
    const [row] = await db.select().from(education).where(eq(education.id, created.id));
    expect(row).toMatchObject({
      type: "degree",
      degree: "BSc in Computer Science and Engineering",
      institution: "Westbrook Institute of Technology",
      location: "Lisbon, Portugal",
      startYear: 2019,
      endYear: 2023,
      result: "CGPA 3.50 / 4.00",
      logoKey: key,
      logoVariants: [
        { key: small, width: 128, height: 128 },
        { key, width: 256, height: 256 },
      ],
      visible: true,
      position: 0,
      version: 1,
    });
    expect(row!.createdAt).toBeInstanceOf(Date);
    await expect(
      db.execute(
        sql`insert into education (type, degree, institution, start_year) values ('diploma', 'x', 'y', 2020)`,
      ),
    ).rejects.toThrow();
    await expect(
      db.execute(sql`insert into education_order (id, version) values (2, 1)`),
    ).rejects.toThrow();
    const indexes = await db.execute<{ indexdef: string }>(
      sql`select indexdef from pg_indexes where tablename = 'education' and indexname = 'education_visible_position_idx'`,
    );
    expect(indexes.rows[0]?.indexdef).toContain('(visible, "position")');
    const columns = await db.execute<{ column_name: string }>(
      sql`select column_name from information_schema.columns where table_name = 'education'`,
    );
    expect(columns.rows.map((c) => c.column_name)).not.toContain("draft");
    expect(columns.rows.map((c) => c.column_name)).not.toContain("slug");
  });

  it("[EDU-002] the public read is tagged education and returns the visible entries in order as the public view", async () => {
    await seed(db);
    await db
      .update(siteSettings)
      .set({ storagePublicBaseUrl: "https://cdn.example.test" })
      .where(eq(siteSettings.id, 1));
    expect(await service.getVisibleEducation()).toEqual([]);
    expect(cacheTagCalls.flat()).toContain("education");
    const { key, small } = logo();
    await create({ degree: "Older", logoKey: key, result: "" });
    await create({ degree: "Hidden", visible: false });
    await create({ type: "course", degree: "Newest", endYear: null, location: "" });
    const list = await service.getVisibleEducation();
    expect(list).toEqual([
      {
        type: "course",
        degree: "Newest",
        institution: "Westbrook Institute of Technology",
        location: "",
        startYear: 2019,
        endYear: null,
        result: "CGPA 3.50 / 4.00",
        logo: null,
      },
      {
        type: "degree",
        degree: "Older",
        institution: "Westbrook Institute of Technology",
        location: "Lisbon, Portugal",
        startYear: 2019,
        endYear: 2023,
        result: "",
        logo: {
          url: `https://cdn.example.test/${small}`,
          url2x: `https://cdn.example.test/${key}`,
        },
      },
    ]);
    const json = JSON.stringify(list);
    for (const forbidden of ['"id"', "version", "updatedAt", "logoKey", "position", "visible"]) {
      expect(json).not.toContain(forbidden);
    }
  });

  it("[EDU-002] the public read returns an empty list when the table is missing", async () => {
    const missing = { select: MISSING_TABLE } as unknown as typeof db;
    expect(await readVisibleEducation(missing)).toEqual([]);
  });

  it("[EDU-002] the public read and the reference source rethrow any error other than a missing table", async () => {
    const down = () => {
      throw Object.assign(new Error("connection refused"), { code: "08006" });
    };
    const broken = { select: down } as unknown as typeof db;
    await expect(readVisibleEducation(broken)).rejects.toThrow("connection refused");
    const brokenFrom = { select: () => ({ from: down }) } as unknown as typeof db;
    await expect(educationReferencesUploadKey(brokenFrom, "k")).rejects.toThrow(
      "connection refused",
    );
  });

  it("[EDU-002] the default seed creates no entries; the sample entry comes only from the sample seed", async () => {
    await seed(db);
    expect(await db.select().from(education)).toEqual([]);
    await seedSample(db);
    expect(SAMPLE_EDUCATION).toEqual([
      {
        type: "degree",
        degree: "BSc in Computer Science and Engineering",
        institution: "Westbrook Institute of Technology",
        location: "Lisbon, Portugal",
        startYear: 2019,
        endYear: 2023,
        result: "CGPA 3.50 / 4.00",
        logoKey: null,
        logoVariants: [],
        visible: true,
      },
    ]);
    expect(await db.select().from(education)).toHaveLength(1);
    // Idempotent.
    await seedSample(db);
    expect(await db.select().from(education)).toHaveLength(1);
  });

  it("[EDU-002] the sample seed skips education on a database without the education table and seeds the rest", async () => {
    const missingEducation = new Proxy(db, {
      get(target, prop, receiver) {
        if (prop === "select") {
          return (...args: Parameters<typeof db.select>) => {
            const builder = target.select(...args);
            const from = builder.from.bind(builder);
            return Object.assign(builder, {
              from: (table: unknown) => {
                if (table === education) {
                  throw new Error("Failed query", {
                    cause: Object.assign(new Error('relation "education" does not exist'), {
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
    await seedSample(missingEducation);
    warn.mockRestore();
    expect(await db.select().from(education)).toEqual([]);
    expect((await db.select().from(project)).length).toBeGreaterThan(0);
  });

  it("[EDU-003] create inserts at the top with version 1, bumps the order version and revalidates a visible entry", async () => {
    const first = await create({ degree: "First" });
    expect(revalidatedTags).toEqual(["education"]);
    const before = await service.readAdminEducationList();
    revalidatedTags.length = 0;
    const second = await service.createEducation(entry({ degree: "Second" }));
    expect(second.ok && second.entry).toMatchObject({ degree: "Second", version: 1, position: 0 });
    expect(second.ok && second.orderVersion).toBe(before.orderVersion + 1);
    expect(revalidatedTags).toEqual(["education"]);
    const after = await service.readAdminEducationList();
    expect(after.items.map((i) => [i.degree, i.position])).toEqual([
      ["Second", 0],
      ["First", 1],
    ]);
    expect(after.orderVersion).toBe(before.orderVersion + 1);
    expect(first.version).toBe(1);
  });

  it("[EDU-003] creating a hidden entry changes nothing public and revalidates nothing", async () => {
    const hidden = await create({ visible: false });
    expect(hidden.visible).toBe(false);
    expect(revalidatedTags).toEqual([]);
  });

  it("[EDU-003] an invalid entry answers validation_failed with field paths and writes nothing", async () => {
    const result = await service.createEducation({ ...entry(), degree: "", startYear: 1900 });
    expect(result).toMatchObject({ ok: false, code: "validation_failed" });
    const paths =
      !result.ok && result.code === "validation_failed"
        ? result.issues.map((i) => i.path.join("."))
        : [];
    expect(paths.sort()).toEqual(["degree", "startYear"]);
    expect(await db.select().from(education)).toEqual([]);
    expect(revalidatedTags).toEqual([]);
  });

  it("[EDU-004] save writes the columns, bumps the version, revalidates before answering and the public read sees it", async () => {
    const created = await create();
    expect((await service.getVisibleEducation())[0]?.degree).toBe(
      "BSc in Computer Science and Engineering",
    );
    revalidatedTags.length = 0;
    const saved = await service.saveEducation(
      created.id,
      entry({ degree: "MSc in Software Engineering", result: "" }),
      created.version,
    );
    expect(saved.ok && saved.entry).toMatchObject({
      id: created.id,
      degree: "MSc in Software Engineering",
      result: "",
      version: created.version + 1,
    });
    expect(revalidatedTags).toEqual(["education"]);
    expect((await service.getVisibleEducation()).map((e) => e.degree)).toEqual([
      "MSc in Software Engineering",
    ]);
  });

  it("[EDU-004] a save of a hidden entry that stays hidden does not revalidate; hiding a shown entry does", async () => {
    const hidden = await create({ visible: false });
    const saved = await service.saveEducation(
      hidden.id,
      entry({ degree: "Still hidden", visible: false }),
      hidden.version,
    );
    expect(saved.ok).toBe(true);
    expect(revalidatedTags).toEqual([]);

    const shown = await create({ degree: "Shown" });
    revalidatedTags.length = 0;
    const hiding = await service.saveEducation(
      shown.id,
      entry({ degree: "Shown", visible: false }),
      shown.version,
    );
    expect(hiding.ok).toBe(true);
    expect(revalidatedTags).toEqual(["education"]);
    expect(await service.getVisibleEducation()).toEqual([]);
  });

  it("[EDU-004] a stale save answers version_conflict and writes nothing; an unknown id answers not_found", async () => {
    const created = await create();
    revalidatedTags.length = 0;
    const stale = await service.saveEducation(
      created.id,
      entry({ degree: "Lost" }),
      created.version + 1,
    );
    expect(stale).toEqual({ ok: false, code: "version_conflict" });
    const [row] = await db.select().from(education).where(eq(education.id, created.id));
    expect([row!.degree, row!.version]).toEqual(["BSc in Computer Science and Engineering", 1]);
    expect(revalidatedTags).toEqual([]);
    expect(await service.saveEducation("00000000-0000-4000-8000-000000000000", entry(), 1)).toEqual(
      { ok: false, code: "not_found" },
    );
    const invalid = await service.saveEducation(
      created.id,
      { ...entry(), endYear: 2000 },
      created.version,
    );
    expect(invalid).toMatchObject({
      ok: false,
      code: "validation_failed",
      issues: [{ path: ["endYear"] }],
    });
  });

  it("[EDU-004] the conditional update writes nothing for a stale version, so of two racing saves only one lands", async () => {
    const created = await create();
    // The write itself, without the service's pre-check: the SQL `version` condition must refuse a stale version.
    await expect(
      writeEducation(db, created.id, entry({ degree: "Stale write" }), created.version + 1),
    ).rejects.toBeInstanceOf(VersionConflictError);
    await expect(
      writeEducation(db, "00000000-0000-4000-8000-000000000000", entry(), 1),
    ).rejects.toBeInstanceOf(EducationMissingError);
    // Two saves based on the same version, run together: exactly one wins and the version moves by one.
    const results = await Promise.allSettled([
      writeEducation(db, created.id, entry({ degree: "First racer" }), created.version),
      writeEducation(db, created.id, entry({ degree: "Second racer" }), created.version),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.filter((r) => r.status === "rejected");
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(VersionConflictError);
    const [row] = await db.select().from(education).where(eq(education.id, created.id));
    expect(row!.version).toBe(created.version + 1);
    expect(["First racer", "Second racer"]).toContain(row!.degree);
  });

  it("[EDU-005] delete removes the row, compacts positions, bumps the order version and revalidates a visible entry", async () => {
    const c = await create({ degree: "C" });
    const b = await create({ degree: "B", visible: false });
    const a = await create({ degree: "A" });
    const before = await service.readAdminEducationList();
    revalidatedTags.length = 0;
    expect(await service.deleteEducation(b.id, b.version)).toEqual({
      ok: true,
      orderVersion: before.orderVersion + 1,
    });
    // B was hidden: nothing public changed.
    expect(revalidatedTags).toEqual([]);
    const middle = await service.readAdminEducationList();
    expect(middle.items.map((i) => [i.degree, i.position])).toEqual([
      ["A", 0],
      ["C", 1],
    ]);
    expect(middle.orderVersion).toBe(before.orderVersion + 1);
    expect(await service.deleteEducation(a.id, a.version)).toEqual({
      ok: true,
      orderVersion: before.orderVersion + 2,
    });
    expect(revalidatedTags).toEqual(["education"]);
    expect(
      (await service.readAdminEducationList()).items.map((i) => [i.degree, i.position]),
    ).toEqual([["C", 0]]);
    expect(c.id).toBeTruthy();
  });

  it("[EDU-005] a stale delete answers version_conflict and deletes nothing; an unknown id answers not_found", async () => {
    const created = await create();
    const { orderVersion } = await service.readAdminEducationList();
    revalidatedTags.length = 0;
    expect(await service.deleteEducation(created.id, created.version + 1)).toEqual({
      ok: false,
      code: "version_conflict",
    });
    expect(await db.select().from(education)).toHaveLength(1);
    expect((await service.readAdminEducationList()).orderVersion).toBe(orderVersion);
    expect(revalidatedTags).toEqual([]);
    expect(await service.deleteEducation("00000000-0000-4000-8000-000000000000", 1)).toEqual({
      ok: false,
      code: "not_found",
    });
  });

  it("[EDU-007] reorder rewrites positions, bumps the order version and revalidates", async () => {
    const c = await create({ degree: "C" });
    const b = await create({ degree: "B" });
    const a = await create({ degree: "A" });
    const before = await service.readAdminEducationList();
    revalidatedTags.length = 0;
    const result = await service.reorderEducation([c.id, a.id, b.id], before.orderVersion);
    expect(result).toEqual({ ok: true, orderVersion: before.orderVersion + 1 });
    expect(revalidatedTags).toEqual(["education"]);
    expect((await service.readAdminEducationList()).items.map((i) => i.degree)).toEqual([
      "C",
      "A",
      "B",
    ]);
    const [order] = await db.select().from(educationOrder);
    expect(order!.version).toBe(before.orderVersion + 1);
    expect((await service.getVisibleEducation()).map((e) => e.degree)).toEqual(["C", "A", "B"]);
  });

  it("[EDU-077] only a save moves an entry's updatedAt: create, reorder and delete leave the other entries' as they were", async () => {
    const stamps = async () =>
      new Map(
        (await db.select({ id: education.id, at: education.updatedAt }).from(education)).map(
          (r) => [r.id, r.at.getTime()],
        ),
      );
    const a = await create({ degree: "A" });
    const b = await create({ degree: "B" });
    const c = await create({ degree: "C" });
    const created = await stamps();

    // A save moves the saved entry only.
    const saved = await service.saveEducation(b.id, entry({ degree: "B2" }), b.version);
    expect(saved.ok).toBe(true);
    const afterSave = await stamps();
    expect(afterSave.get(b.id)!).toBeGreaterThan(created.get(b.id)!);
    expect([afterSave.get(a.id), afterSave.get(c.id)]).toEqual([
      created.get(a.id),
      created.get(c.id),
    ]);

    // A reorder rewrites every position but saves no entry.
    const list = await service.readAdminEducationList();
    const reordered = await service.reorderEducation([a.id, b.id, c.id], list.orderVersion);
    expect(reordered.ok).toBe(true);
    expect(await stamps()).toEqual(afterSave);

    // A create shifts the others down; a delete closes the gap: neither saves them.
    const d = await create({ degree: "D" });
    const afterCreate = await stamps();
    afterCreate.delete(d.id);
    expect(afterCreate).toEqual(afterSave);
    const removed = await service.deleteEducation(a.id, a.version);
    expect(removed.ok).toBe(true);
    const afterDelete = await stamps();
    expect([afterDelete.get(b.id), afterDelete.get(c.id)]).toEqual([
      afterSave.get(b.id),
      afterSave.get(c.id),
    ]);

    // The Overview activity therefore lists the real writes, newest first: D created, B saved, C created.
    const { educationOverviewSource } = await import("../server/overview");
    const activity = await educationOverviewSource().activity!();
    expect(activity.map((i) => i.subject)).toEqual(["D", "B2", "C"]);
  });

  it("[EDU-007] a stale order version or a mismatched id set answers version_conflict and changes nothing", async () => {
    const b = await create({ degree: "B" });
    const a = await create({ degree: "A" });
    const { orderVersion } = await service.readAdminEducationList();
    revalidatedTags.length = 0;
    const conflict = { ok: false, code: "version_conflict" };
    expect(await service.reorderEducation([b.id, a.id], orderVersion - 1)).toEqual(conflict);
    expect(await service.reorderEducation([b.id], orderVersion)).toEqual(conflict);
    expect(await service.reorderEducation([b.id, b.id], orderVersion)).toEqual(conflict);
    expect(
      await service.reorderEducation([b.id, "00000000-0000-4000-8000-000000000000"], orderVersion),
    ).toEqual(conflict);
    expect(revalidatedTags).toEqual([]);
    const after = await service.readAdminEducationList();
    expect(after.items.map((i) => i.id)).toEqual([a.id, b.id]);
    expect(after.orderVersion).toBe(orderVersion);
  });

  it("[EDU-008] a hidden entry never reaches the cached public read", async () => {
    await create({ degree: "Secret hidden degree", visible: false });
    await create({ degree: "Shown" });
    const list = await service.getVisibleEducation();
    expect(list.map((e) => e.degree)).toEqual(["Shown"]);
    expect(JSON.stringify(list)).not.toContain("Secret hidden degree");
  });

  it("[EDU-013] education is a required reference source; a missing table holds no keys", async () => {
    expect(REQUIRED_UPLOAD_KEY_SOURCES).toContain("education");
    const { key, small } = logo();
    await create({ logoKey: key });
    expect(await educationReferencesUploadKey(db, key)).toBe(true);
    expect(await educationReferencesUploadKey(db, small)).toBe(true);
    expect(await educationReferencesUploadKey(db, "uploads/2026/other-w256.webp")).toBe(false);
    expect(await isUploadKeyReferencedAnywhere(db, small)).toBe(true);
    const missing = { select: () => ({ from: MISSING_TABLE }) } as unknown as typeof db;
    expect(await educationReferencesUploadKey(missing, key)).toBe(false);
    // Without the registered education source nothing may be deleted.
    const { educationReferencesUploadKey: source } = await import("../server/key-references");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    registerUploadKeyReferenceSource("education", null);
    expect(await isUploadKeyReferencedAnywhere(db, "uploads/2026/free-w256.webp")).toBe(true);
    registerUploadKeyReferenceSource("education", source);
    log.mockRestore();
    expect(await isUploadKeyReferencedAnywhere(db, "uploads/2026/free-w256.webp")).toBe(false);
  });

  it("[EDU-013] a save replacing the logo deletes the old logo objects after the revalidation", async () => {
    const storage = createFakeStorage();
    const old = logo();
    const next = logo();
    for (const k of [old.key, old.small, next.key, next.small])
      await storage.put(k, new Uint8Array([1]), "image/webp");
    const created = await create({ logoKey: old.key });
    events.length = 0;
    const realDelete = storage.delete.bind(storage);
    storage.delete = async (k) => {
      events.push(`delete:${k}`);
      return realDelete(k);
    };
    const saved = await service.saveEducation(
      created.id,
      entry({ logoKey: next.key }),
      created.version,
      { storage },
    );
    expect(saved.ok).toBe(true);
    expect(await storage.get(old.key)).toBeNull();
    expect(await storage.get(old.small)).toBeNull();
    expect(await storage.get(next.key)).not.toBeNull();
    expect(events[0]).toBe("revalidate:education");
    expect(events.slice(1).sort()).toEqual([`delete:${old.key}`, `delete:${old.small}`].sort());
  });

  it("[EDU-013] removing the logo of a hidden entry deletes its objects without a revalidation", async () => {
    const storage = createFakeStorage();
    const own = logo();
    for (const k of [own.key, own.small]) await storage.put(k, new Uint8Array([1]), "image/webp");
    const created = await create({ logoKey: own.key, visible: false });
    await service.saveEducation(
      created.id,
      entry({ logoKey: null, visible: false }),
      created.version,
      { storage },
    );
    expect(revalidatedTags).toEqual([]);
    expect(storage.objects.size).toBe(0);
  });

  it("[EDU-013] delete removes the entry's logo except keys another entry, an Experience role or a project stores", async () => {
    const storage = createFakeStorage();
    const own = logo();
    const sharedWithEntry = logo();
    const sharedWithRole = logo();
    const sharedWithProject = logo();
    for (const l of [own, sharedWithEntry, sharedWithRole, sharedWithProject]) {
      for (const k of [l.key, l.small]) await storage.put(k, new Uint8Array([1]), "image/webp");
    }
    const target = await create({ logoKey: own.key });
    await create({ degree: "Other", logoKey: sharedWithEntry.key });
    await experienceFeature.createExperienceDraft({
      ...experienceFeature.emptyExperienceEditable(),
      slug: undefined,
      company: "Acme",
      logoKey: sharedWithRole.key,
      logoVariants: [{ key: sharedWithRole.small, width: 128, height: 128 }],
    });
    await projectsFeature.createProjectDraft({
      ...projectsFeature.emptyProjectEditable(),
      slug: undefined,
      name: "Skyvoya",
      ogImageKey: sharedWithProject.key,
    });
    // An entry sharing the project's key: deleting it removes its own -w128 but keeps the key the project stores.
    const decoy = await create({ degree: "Decoy", logoKey: sharedWithProject.key, visible: false });
    await service.deleteEducation(decoy.id, decoy.version, { storage });
    expect(await storage.get(sharedWithProject.key)).not.toBeNull();
    expect(await storage.get(sharedWithProject.small)).toBeNull();

    // The target also holds keys another entry and a role store; its delete removes only its own objects.
    await db
      .update(education)
      .set({
        logoVariants: [
          { key: own.small, width: 128, height: 128 },
          { key: sharedWithEntry.small, width: 128, height: 128 },
          { key: sharedWithRole.small, width: 128, height: 128 },
        ],
      })
      .where(eq(education.id, target.id));
    await service.deleteEducation(target.id, target.version, { storage });
    expect(await storage.get(own.key)).toBeNull();
    expect(await storage.get(own.small)).toBeNull();
    expect(await storage.get(sharedWithEntry.small)).not.toBeNull();
    expect(await storage.get(sharedWithRole.small)).not.toBeNull();
  });

  it("[EDU-013] Experience and Projects cleanups never delete a logo an entry holds", async () => {
    const storage = createFakeStorage();
    const shared = logo();
    await storage.put(shared.key, new Uint8Array([1]), "image/webp");
    await create({ logoKey: shared.key });
    const role = await experienceFeature.createExperienceDraft({
      ...experienceFeature.emptyExperienceEditable(),
      slug: undefined,
      company: "Acme",
      logoKey: shared.key,
    });
    await experienceFeature.deleteExperience(role.id, role.version, { storage });
    expect(await storage.get(shared.key)).not.toBeNull();
    const item = await projectsFeature.createProjectDraft({
      ...projectsFeature.emptyProjectEditable(),
      slug: undefined,
      name: "Skyvoya",
      ogImageKey: shared.key,
    });
    await projectsFeature.deleteProject(item.id, item.version, { storage });
    expect(await storage.get(shared.key)).not.toBeNull();
    // Once no entry stores it, the same cleanup deletes it.
    await db.delete(education);
    const again = await experienceFeature.createExperienceDraft({
      ...experienceFeature.emptyExperienceEditable(),
      slug: undefined,
      company: "Acme",
      logoKey: shared.key,
    });
    await experienceFeature.deleteExperience(again.id, again.version, { storage });
    expect(await storage.get(shared.key)).toBeNull();
  });

  it("[EDU-013] cleanup is best effort: a failing lookup or unavailable storage keeps the objects and the write succeeds", async () => {
    const storage = createFakeStorage();
    const own = logo();
    await storage.put(own.key, new Uint8Array([1]), "image/webp");
    const created = await create({ logoKey: own.key });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const saved = await service.saveEducation(
      created.id,
      entry({ logoKey: null }),
      created.version,
      {
        storage,
        isReferenced: async () => {
          throw new Error("db down");
        },
      },
    );
    expect(saved.ok && saved.entry.logoKey).toBeNull();
    expect(await storage.get(own.key)).not.toBeNull();
    const again = await create({ degree: "Second", logoKey: own.key });
    const deleted = await service.deleteEducation(again.id, again.version, {
      getStorage: async () => {
        throw new Error("storage not configured");
      },
    });
    log.mockRestore();
    expect(deleted).toEqual({ ok: true, orderVersion: expect.any(Number) });
    expect(await service.readAdminEducation(again.id)).toBeNull();
    expect(await storage.get(own.key)).not.toBeNull();
  });
});
