import { eq, sql } from "drizzle-orm";
import { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeStorage } from "@/features/storage/testing";
import {
  education,
  homepageLayout,
  project,
  siteSettings,
  techStackGroups,
  techStackSettings,
  technologies,
} from "@/server/db/schema";
import { seed } from "@/server/db/seed";
import { SAMPLE_TECH_STACK, SAMPLE_TECH_STACK_SECTION, seedSample } from "@/server/db/seed-sample";
import { resetTestDb } from "@/server/db/test-helpers";
import { testDbNotReadyReason } from "@/server/db/test-ready";
import type { TechnologyInput } from "../schemas/tech-stack";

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
    for (const table of ["tech_stack_groups", "technologies", "tech_stack_settings"]) {
      await probe.query(`select 1 from ${table} limit 1`);
    }
    return undefined;
  } catch {
    return "tech stack tables missing (run `pnpm db:migrate:test`)";
  } finally {
    await probe.end().catch(() => {});
  }
}

const notReady = await notReadyReason();
if (notReady) {
  const message = `Integration tests need a prepared test branch: ${notReady}`;
  if (process.env.CI) {
    it("[TEC-001] the test database is prepared in CI", () => {
      throw new Error(message);
    });
  } else {
    console.warn(`[skipped] ${message}`);
  }
}

const { getDb } = await import("@/server/db/client");
// The feature entry points register their upload key reference sources; every required one must be registered
// before any object is deleted (TEC-015).
await import("@/features/profile");
await import("@/features/experience");
await import("@/features/projects");
const educationFeature = await import("@/features/education");
await import("@/features/pages");
await import("@/features/blog");
await import("@/features/testimonials");
await import("../index");
const service = await import("../server/service");
const { readVisibleTechStack, writeTechnology, TechStackMissingError } =
  await import("../server/queries");
const { VersionConflictError } = await import("@/server/errors");
const { techStackReferencesUploadKey } = await import("../server/key-references");
const {
  isUploadKeyReferencedAnywhere,
  REQUIRED_UPLOAD_KEY_SOURCES,
  registerUploadKeyReferenceSource,
} = await import("@/features/storage");

const UNKNOWN = "00000000-0000-4000-8000-000000000000";
const conflict = { ok: false, code: "version_conflict" };
const mismatch = { ok: false, code: "order_mismatch" };

let seq = 0;
/** A fresh processed logo key (`-w256`) and its `-w128` sibling. */
function logo(): { key: string; small: string } {
  seq += 1;
  const base = `uploads/2026/00000000-0000-4000-8000-${String(seq).padStart(12, "0")}`;
  return { key: `${base}-w256.webp`, small: `${base}-w128.webp` };
}

async function group(name: string) {
  const result = await service.createGroup({ name });
  if (!result.ok) throw new Error(`group create failed: ${result.code}`);
  return result.group;
}

function tech(groupId: string, overrides: Partial<TechnologyInput> = {}): TechnologyInput {
  return { name: "Next.js", groupId, monogram: "", logoKey: null, visible: true, ...overrides };
}

async function create(groupId: string, overrides: Partial<TechnologyInput> = {}) {
  const result = await service.createTechnology(tech(groupId, overrides));
  if (!result.ok) throw new Error(`create failed: ${result.code}`);
  return result.technology;
}

/** The group's current version, read from the admin state. */
async function groupVersion(id: string): Promise<number> {
  const state = await service.readAdminTechStack();
  return state.groups.find((g) => g.id === id)!.version;
}

/** Names and positions of a group's technologies, in order. */
async function itemsOf(id: string): Promise<[string, number][]> {
  const state = await service.readAdminTechStack();
  return state.groups.find((g) => g.id === id)!.technologies.map((t) => [t.name, t.position]);
}

const MISSING_TABLE = () => {
  throw Object.assign(new Error('relation "technologies" does not exist'), { code: "42P01" });
};

describe.skipIf(Boolean(notReady))("tech stack data and service", { timeout: 60_000 }, () => {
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

  it("[TEC-001] the tables hold groups and technologies with a cascading group FK, an index on (group_id, position) and a single settings row", async () => {
    const frontend = await group("Frontend");
    const { key, small } = logo();
    const created = await create(frontend.id, { monogram: "N", logoKey: key });
    const [row] = await db.select().from(technologies).where(eq(technologies.id, created.id));
    expect(row).toMatchObject({
      groupId: frontend.id,
      name: "Next.js",
      monogram: "N",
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
    const [groupRow] = await db
      .select()
      .from(techStackGroups)
      .where(eq(techStackGroups.id, frontend.id));
    expect(groupRow).toMatchObject({ name: "Frontend", position: 0 });
    const indexes = await db.execute<{ indexdef: string }>(
      sql`select indexdef from pg_indexes where tablename = 'technologies' and indexname = 'technologies_group_position_idx'`,
    );
    expect(indexes.rows[0]?.indexdef).toContain('(group_id, "position")');
    // A technology needs an existing group; deleting the group deletes its technologies.
    await expect(
      db.execute(sql`insert into technologies (group_id, name) values (${UNKNOWN}, 'x')`),
    ).rejects.toThrow();
    await db.delete(techStackGroups).where(eq(techStackGroups.id, frontend.id));
    expect(await db.select().from(technologies)).toEqual([]);
    // One settings row with a fixed scroll speed list.
    await expect(
      db.execute(sql`insert into tech_stack_settings (id) values (2)`),
    ).rejects.toThrow();
    await expect(
      db.execute(sql`insert into tech_stack_settings (id, scroll_speed) values (1, 'warp')`),
    ).rejects.toThrow();
    const columns = await db.execute<{ column_name: string }>(
      sql`select column_name from information_schema.columns where table_name = 'technologies'`,
    );
    expect(columns.rows.map((c) => c.column_name)).not.toContain("slug");
    expect(columns.rows.map((c) => c.column_name)).not.toContain("draft");
  });

  it("[TEC-001] a database without the settings row reads the display defaults with both versions at 0", async () => {
    expect(await db.select().from(techStackSettings)).toEqual([]);
    const state = await service.readAdminTechStack();
    expect([state.settings, state.groupsVersion, state.settingsVersion]).toEqual([
      { autoScroll: false, showNames: true, grayscaleUntilHover: false, scrollSpeed: "slow" },
      0,
      0,
    ]);
    expect((await service.getVisibleTechStack()).display).toEqual({
      autoScroll: false,
      showNames: true,
      grayscaleUntilHover: false,
      scrollSpeed: "slow",
    });
  });

  it("[TEC-002] the public read is tagged tech-stack and returns the visible groups and technologies in order as the public view", async () => {
    await seed(db);
    await db
      .update(siteSettings)
      .set({ storagePublicBaseUrl: "https://cdn.example.test" })
      .where(eq(siteSettings.id, 1));
    expect(await service.getVisibleTechStack()).toEqual({
      groups: [],
      display: {
        autoScroll: false,
        showNames: true,
        grayscaleUntilHover: false,
        scrollSpeed: "slow",
      },
    });
    expect(cacheTagCalls.flat()).toContain("tech-stack");
    const frontend = await group("Frontend");
    const hiddenOnly = await group("All hidden");
    const tools = await group("Tools & AI");
    const { key, small } = logo();
    await create(frontend.id, { name: "Next.js" });
    await create(frontend.id, { name: "React", logoKey: key });
    await create(frontend.id, { name: "Secret", visible: false });
    await create(frontend.id, { name: "REST APIs", monogram: "{ }" });
    await create(hiddenOnly.id, { name: "Hidden tool", visible: false });
    await create(tools.id, { name: "VS Code" });
    const stack = await service.getVisibleTechStack();
    expect(stack).toEqual({
      groups: [
        {
          name: "Frontend",
          items: [
            { name: "Next.js", monogram: "N", logo: null },
            {
              name: "React",
              monogram: "R",
              logo: {
                url: `https://cdn.example.test/${small}`,
                url2x: `https://cdn.example.test/${key}`,
              },
            },
            { name: "REST APIs", monogram: "{ }", logo: null },
          ],
        },
        { name: "Tools & AI", items: [{ name: "VS Code", monogram: "VC", logo: null }] },
      ],
      display: {
        autoScroll: false,
        showNames: true,
        grayscaleUntilHover: false,
        scrollSpeed: "slow",
      },
    });
    const json = JSON.stringify(stack);
    for (const forbidden of [
      '"id"',
      "version",
      "updatedAt",
      "logoKey",
      "position",
      "visible",
      "groupId",
    ]) {
      expect(json).not.toContain(forbidden);
    }
  });

  it("[TEC-002] the public read returns no groups and the display defaults when the tables are missing", async () => {
    const missing = { select: () => ({ from: MISSING_TABLE }) } as unknown as typeof db;
    expect(await readVisibleTechStack(missing)).toEqual({
      groups: [],
      display: {
        autoScroll: false,
        showNames: true,
        grayscaleUntilHover: false,
        scrollSpeed: "slow",
      },
    });
  });

  it("[TEC-002] the public read rethrows any error other than a missing table", async () => {
    const down = () => {
      throw Object.assign(new Error("connection refused"), { code: "08006" });
    };
    const broken = { select: () => ({ from: down }) } as unknown as typeof db;
    await expect(readVisibleTechStack(broken)).rejects.toThrow("connection refused");
  });

  it("[TEC-015] the reference source rethrows any error other than a missing table", async () => {
    const down = () => {
      throw Object.assign(new Error("connection refused"), { code: "08006" });
    };
    const broken = { select: () => ({ from: down }) } as unknown as typeof db;
    await expect(techStackReferencesUploadKey(broken, "k")).rejects.toThrow("connection refused");
  });

  it("[TEC-002] the default seed creates no tech stack; the sample comes only from the sample seed and is idempotent", async () => {
    await seed(db);
    expect(await db.select().from(techStackGroups)).toEqual([]);
    expect(await db.select().from(technologies)).toEqual([]);
    const [defaultLayout] = await db.select().from(homepageLayout);
    expect(defaultLayout!.sections.find((s) => s.type === "stack")).toEqual({
      type: "stack",
      visible: true,
    });
    await seedSample(db);
    const stack = await service.readAdminTechStack();
    expect(
      stack.groups.map((g) => [g.name, g.technologies.map((t) => [t.name, t.monogram])]),
    ).toEqual(
      SAMPLE_TECH_STACK.map((g) => [g.name, g.technologies.map((t) => [t.name, t.monogram])]),
    );
    expect(stack.groups.flatMap((g) => g.technologies)).toHaveLength(18);
    expect(stack.groups.flatMap((g) => g.technologies).every((t) => t.visible && !t.logoKey)).toBe(
      true,
    );
    expect(stack.settings).toEqual({
      autoScroll: false,
      showNames: true,
      grayscaleUntilHover: false,
      scrollSpeed: "slow",
    });
    const [layout] = await db.select().from(homepageLayout);
    expect(layout!.sections.find((s) => s.type === "stack")).toEqual({
      type: "stack",
      visible: true,
      ...SAMPLE_TECH_STACK_SECTION,
    });
    expect(layout!.version).toBe(defaultLayout!.version + 1);
    // Idempotent: nothing is added or changed by a second run.
    await seedSample(db);
    expect(await db.select().from(techStackGroups)).toHaveLength(3);
    expect(await db.select().from(technologies)).toHaveLength(18);
    expect((await db.select().from(homepageLayout))[0]!.version).toBe(layout!.version);
    // A title set by the owner or a test is never overwritten.
    await db
      .update(homepageLayout)
      .set({
        sections: layout!.sections.map((s) =>
          s.type === "stack" ? { type: "stack", visible: true, title: "Tools" } : s,
        ),
      })
      .where(eq(homepageLayout.id, 1));
    await db.delete(techStackGroups);
    await seedSample(db);
    const [kept] = await db.select().from(homepageLayout);
    expect(kept!.sections.find((s) => s.type === "stack")).toEqual({
      type: "stack",
      visible: true,
      title: "Tools",
    });
  });

  it("[TEC-002] the sample seed skips the tech stack on a database without its tables and seeds the rest", async () => {
    const missingTechStack = new Proxy(db, {
      get(target, prop, receiver) {
        if (prop === "select") {
          return (...args: Parameters<typeof db.select>) => {
            const builder = target.select(...args);
            const from = builder.from.bind(builder);
            return Object.assign(builder, {
              from: (table: unknown) => {
                if (table === techStackGroups) {
                  throw new Error("Failed query", {
                    cause: Object.assign(new Error('relation "tech_stack_groups" does not exist'), {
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
    await seedSample(missingTechStack);
    warn.mockRestore();
    expect(await db.select().from(technologies)).toEqual([]);
    expect((await db.select().from(project)).length).toBeGreaterThan(0);
    expect((await db.select().from(education)).length).toBeGreaterThan(0);
  });

  it("[TEC-003] create appends to its group with version 1, bumps the group version and revalidates a visible technology", async () => {
    const frontend = await group("Frontend");
    const before = await groupVersion(frontend.id);
    expect(revalidatedTags).toEqual([]);
    const first = await service.createTechnology(tech(frontend.id, { name: "Next.js" }));
    expect(first.ok && first.groupVersion).toBe(before + 1);
    expect(revalidatedTags).toEqual(["tech-stack"]);
    revalidatedTags.length = 0;
    const second = await service.createTechnology(tech(frontend.id, { name: "React" }));
    expect(second.ok && second.technology).toMatchObject({
      name: "React",
      groupId: frontend.id,
      version: 1,
      position: 1,
    });
    expect(second.ok && second.groupVersion).toBe(before + 2);
    expect(revalidatedTags).toEqual(["tech-stack"]);
    expect(await itemsOf(frontend.id)).toEqual([
      ["Next.js", 0],
      ["React", 1],
    ]);
    expect(await groupVersion(frontend.id)).toBe(before + 2);
  });

  it("[TEC-003] creating a hidden technology revalidates nothing; an unknown group answers not_found; invalid input writes nothing", async () => {
    const frontend = await group("Frontend");
    const hidden = await create(frontend.id, { visible: false });
    expect(hidden.visible).toBe(false);
    expect(revalidatedTags).toEqual([]);
    expect(await service.createTechnology(tech(UNKNOWN))).toEqual({ ok: false, code: "not_found" });
    const invalid = await service.createTechnology({
      ...tech(frontend.id),
      name: "",
      monogram: "ABCD",
    });
    expect(invalid).toMatchObject({ ok: false, code: "validation_failed" });
    const paths =
      !invalid.ok && invalid.code === "validation_failed"
        ? invalid.issues.map((i) => i.path.join("."))
        : [];
    expect([...new Set(paths)].sort()).toEqual(["monogram", "name"]);
    expect(await db.select().from(technologies)).toHaveLength(1);
    expect(revalidatedTags).toEqual([]);
  });

  it("[TEC-004] save writes the columns, bumps the version, revalidates before answering and the public read sees it", async () => {
    const frontend = await group("Frontend");
    const created = await create(frontend.id);
    expect((await service.getVisibleTechStack()).groups[0]!.items[0]!.name).toBe("Next.js");
    revalidatedTags.length = 0;
    const saved = await service.saveTechnology(
      created.id,
      tech(frontend.id, { name: "Next.js 15", monogram: "A" }),
      created.version,
    );
    expect(saved.ok && saved.technology).toMatchObject({
      id: created.id,
      name: "Next.js 15",
      monogram: "A",
      version: created.version + 1,
    });
    expect(saved.ok && saved.groupVersions).toEqual({});
    expect(revalidatedTags).toEqual(["tech-stack"]);
    expect((await service.getVisibleTechStack()).groups[0]!.items).toEqual([
      { name: "Next.js 15", monogram: "A", logo: null },
    ]);
  });

  it("[TEC-004] a save of a hidden technology that stays hidden does not revalidate; hiding a shown one does", async () => {
    const frontend = await group("Frontend");
    const hidden = await create(frontend.id, { visible: false });
    const saved = await service.saveTechnology(
      hidden.id,
      tech(frontend.id, { name: "Still hidden", visible: false }),
      hidden.version,
    );
    expect(saved.ok).toBe(true);
    expect(revalidatedTags).toEqual([]);
    const shown = await create(frontend.id, { name: "Shown" });
    revalidatedTags.length = 0;
    const hiding = await service.saveTechnology(
      shown.id,
      tech(frontend.id, { name: "Shown", visible: false }),
      shown.version,
    );
    expect(hiding.ok).toBe(true);
    expect(revalidatedTags).toEqual(["tech-stack"]);
    expect((await service.getVisibleTechStack()).groups).toEqual([]);
  });

  it("[TEC-004] a changed group moves the technology to the end of the target group, compacts the old one and bumps both versions", async () => {
    const frontend = await group("Frontend");
    const backend = await group("Backend & data");
    const next = await create(frontend.id, { name: "Next.js" });
    const node = await create(frontend.id, { name: "Node.js" });
    await create(frontend.id, { name: "React" });
    await create(backend.id, { name: "PostgreSQL" });
    const [fromBefore, toBefore] = [
      await groupVersion(frontend.id),
      await groupVersion(backend.id),
    ];
    revalidatedTags.length = 0;
    const moved = await service.saveTechnology(
      node.id,
      tech(backend.id, { name: "Node.js" }),
      node.version,
    );
    expect(moved.ok && moved.technology).toMatchObject({
      groupId: backend.id,
      position: 1,
      version: node.version + 1,
    });
    expect(moved.ok && moved.groupVersions).toEqual({
      [frontend.id]: fromBefore + 1,
      [backend.id]: toBefore + 1,
    });
    expect(revalidatedTags).toEqual(["tech-stack"]);
    expect(await itemsOf(frontend.id)).toEqual([
      ["Next.js", 0],
      ["React", 1],
    ]);
    expect(await itemsOf(backend.id)).toEqual([
      ["PostgreSQL", 0],
      ["Node.js", 1],
    ]);
    // A move into an unknown group answers not_found and changes nothing.
    expect(
      await service.saveTechnology(next.id, tech(UNKNOWN, { name: "Next.js" }), next.version),
    ).toEqual({ ok: false, code: "not_found" });
    expect(await itemsOf(frontend.id)).toEqual([
      ["Next.js", 0],
      ["React", 1],
    ]);
    expect(await groupVersion(frontend.id)).toBe(fromBefore + 1);
  });

  it("[TEC-004] a stale save answers version_conflict and writes nothing; an unknown id answers not_found", async () => {
    const frontend = await group("Frontend");
    const backend = await group("Backend & data");
    const created = await create(frontend.id);
    revalidatedTags.length = 0;
    expect(
      await service.saveTechnology(
        created.id,
        tech(frontend.id, { name: "Lost" }),
        created.version + 1,
      ),
    ).toEqual(conflict);
    // A stale move writes nothing either: neither group version moves.
    const versions = [await groupVersion(frontend.id), await groupVersion(backend.id)];
    expect(await service.saveTechnology(created.id, tech(backend.id), created.version + 1)).toEqual(
      conflict,
    );
    expect([await groupVersion(frontend.id), await groupVersion(backend.id)]).toEqual(versions);
    const [row] = await db.select().from(technologies).where(eq(technologies.id, created.id));
    expect([row!.name, row!.version, row!.groupId]).toEqual(["Next.js", 1, frontend.id]);
    expect(revalidatedTags).toEqual([]);
    expect(await service.saveTechnology(UNKNOWN, tech(frontend.id), 1)).toEqual({
      ok: false,
      code: "not_found",
    });
  });

  it("[TEC-004] the conditional write refuses a stale version, so of two racing saves only one lands", async () => {
    const frontend = await group("Frontend");
    const backend = await group("Backend & data");
    const created = await create(frontend.id);
    await expect(
      writeTechnology(db, created.id, tech(frontend.id, { name: "Stale" }), created.version + 1),
    ).rejects.toBeInstanceOf(VersionConflictError);
    await expect(
      writeTechnology(
        db,
        created.id,
        tech(backend.id, { name: "Stale move" }),
        created.version + 1,
      ),
    ).rejects.toBeInstanceOf(VersionConflictError);
    await expect(writeTechnology(db, UNKNOWN, tech(frontend.id), 1)).rejects.toBeInstanceOf(
      TechStackMissingError,
    );
    const results = await Promise.allSettled([
      writeTechnology(db, created.id, tech(frontend.id, { name: "First racer" }), created.version),
      writeTechnology(db, created.id, tech(backend.id, { name: "Second racer" }), created.version),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.filter((r) => r.status === "rejected");
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(VersionConflictError);
    const [row] = await db.select().from(technologies).where(eq(technologies.id, created.id));
    expect(row!.version).toBe(created.version + 1);
    expect(["First racer", "Second racer"]).toContain(row!.name);
  });

  it("[TEC-005] delete removes the row, compacts its group, bumps the group version and revalidates a visible technology", async () => {
    const frontend = await group("Frontend");
    const a = await create(frontend.id, { name: "A" });
    const b = await create(frontend.id, { name: "B", visible: false });
    await create(frontend.id, { name: "C" });
    const before = await groupVersion(frontend.id);
    revalidatedTags.length = 0;
    expect(await service.deleteTechnology(b.id, b.version)).toEqual({
      ok: true,
      groupId: frontend.id,
      groupVersion: before + 1,
    });
    expect(revalidatedTags).toEqual([]);
    expect(await itemsOf(frontend.id)).toEqual([
      ["A", 0],
      ["C", 1],
    ]);
    expect(await service.deleteTechnology(a.id, a.version)).toEqual({
      ok: true,
      groupId: frontend.id,
      groupVersion: before + 2,
    });
    expect(revalidatedTags).toEqual(["tech-stack"]);
    expect(await itemsOf(frontend.id)).toEqual([["C", 0]]);
  });

  it("[TEC-005] a stale delete answers version_conflict and deletes nothing; an unknown id answers not_found", async () => {
    const frontend = await group("Frontend");
    const created = await create(frontend.id);
    const before = await groupVersion(frontend.id);
    revalidatedTags.length = 0;
    expect(await service.deleteTechnology(created.id, created.version + 1)).toEqual(conflict);
    expect(await db.select().from(technologies)).toHaveLength(1);
    expect(await groupVersion(frontend.id)).toBe(before);
    expect(revalidatedTags).toEqual([]);
    expect(await service.deleteTechnology(UNKNOWN, 1)).toEqual({ ok: false, code: "not_found" });
  });

  it("[TEC-006] group names are unique case-insensitively after trimming: name_taken with the path name", async () => {
    const frontend = await group("Frontend");
    const taken = {
      ok: false,
      code: "name_taken",
      issues: [{ path: ["name"], message: "A group with this name already exists." }],
    };
    expect(await service.createGroup({ name: "  frontend " })).toEqual(taken);
    expect(await db.select().from(techStackGroups)).toHaveLength(1);
    const tools = await group("Tools");
    expect(await service.renameGroup(tools.id, { name: "FRONTEND" }, tools.version)).toEqual(taken);
    const [row] = await db.select().from(techStackGroups).where(eq(techStackGroups.id, tools.id));
    expect([row!.name, row!.version]).toEqual(["Tools", tools.version]);
    // Renaming a group to a different case of its own name is fine; a non-Latin name is unique by itself.
    expect(
      await service.renameGroup(frontend.id, { name: "FrontEnd" }, frontend.version),
    ).toMatchObject({
      ok: true,
    });
    expect((await service.createGroup({ name: "ফ্রন্টএন্ড" })).ok).toBe(true);
    expect(await service.createGroup({ name: "ফ্রন্টএন্ড" })).toEqual(taken);
    expect(await service.createGroup({ name: "" })).toMatchObject({
      ok: false,
      code: "validation_failed",
      issues: [{ path: ["name"] }],
    });
  });

  it("[TEC-006] non-ASCII group names are unique case-insensitively too, whatever the database collation", async () => {
    const taken = { ok: false, code: "name_taken" };
    expect((await service.createGroup({ name: "DONNÉES" })).ok).toBe(true);
    expect(await service.createGroup({ name: "données" })).toMatchObject(taken);
    // A decomposed "é" (e + combining acute) is the same name as the composed one.
    expect(await service.createGroup({ name: "donne\u0301es" })).toMatchObject(taken);
    expect((await service.createGroup({ name: "Фронт" })).ok).toBe(true);
    expect(await service.createGroup({ name: "ФРОНТ" })).toMatchObject(taken);
    const other = await group("Other");
    expect(await service.renameGroup(other.id, { name: "фронт" }, other.version)).toMatchObject(
      taken,
    );
    expect((await db.select().from(techStackGroups)).map((g) => g.name).sort()).toEqual(
      ["DONNÉES", "Other", "Фронт"].sort(),
    );
  });

  it("[TEC-007] a group is appended at the end and bumps the group order version without a revalidation", async () => {
    const first = await service.createGroup({ name: "Frontend" });
    const second = await service.createGroup({ name: " Backend & data " });
    expect(first.ok && first.groupsVersion).toBe(1);
    expect(second.ok && second.group).toMatchObject({
      name: "Backend & data",
      position: 1,
      version: 1,
      technologies: [],
    });
    expect(second.ok && second.groupsVersion).toBe(2);
    expect((await service.readAdminTechStack()).groupsVersion).toBe(2);
    expect(revalidatedTags).toEqual([]);
  });

  it("[TEC-007] rename is version checked and revalidates only when the group shows a visible technology", async () => {
    const empty = await group("Empty");
    const renamed = await service.renameGroup(empty.id, { name: "Still empty" }, empty.version);
    expect(renamed.ok && renamed.group).toMatchObject({
      name: "Still empty",
      version: empty.version + 1,
    });
    expect(revalidatedTags).toEqual([]);
    expect(await service.renameGroup(empty.id, { name: "Lost" }, empty.version)).toEqual(conflict);
    expect(await service.renameGroup(UNKNOWN, { name: "Lost" }, 1)).toEqual({
      ok: false,
      code: "not_found",
    });
    const frontend = await group("Frontend");
    await create(frontend.id);
    revalidatedTags.length = 0;
    const version = await groupVersion(frontend.id);
    const shown = await service.renameGroup(frontend.id, { name: "Front end" }, version);
    expect(shown.ok).toBe(true);
    expect(revalidatedTags).toEqual(["tech-stack"]);
    expect((await service.getVisibleTechStack()).groups.map((g) => g.name)).toEqual(["Front end"]);
  });

  it("[TEC-007] delete removes the group and its technologies, compacts the group order and bumps its version", async () => {
    const a = await group("A");
    const b = await group("B");
    const c = await group("C");
    await create(b.id, { name: "B1" });
    await create(b.id, { name: "B2", visible: false });
    const before = await service.readAdminTechStack();
    revalidatedTags.length = 0;
    const bVersion = await groupVersion(b.id);
    expect(await service.deleteGroup(b.id, bVersion - 1)).toEqual(conflict);
    expect(await db.select().from(technologies)).toHaveLength(2);
    expect((await service.readAdminTechStack()).groupsVersion).toBe(before.groupsVersion);
    expect(await service.deleteGroup(b.id, bVersion)).toEqual({
      ok: true,
      groupsVersion: before.groupsVersion + 1,
    });
    expect(revalidatedTags).toEqual(["tech-stack"]);
    expect(await db.select().from(technologies)).toEqual([]);
    const after = await service.readAdminTechStack();
    expect(after.groups.map((g) => [g.name, g.position])).toEqual([
      ["A", 0],
      ["C", 1],
    ]);
    // An empty or all-hidden group's delete changes nothing public.
    revalidatedTags.length = 0;
    expect((await service.deleteGroup(c.id, c.version)).ok).toBe(true);
    expect(revalidatedTags).toEqual([]);
    expect(await service.deleteGroup(UNKNOWN, 1)).toEqual({ ok: false, code: "not_found" });
    expect(a.id).toBeTruthy();
  });

  it("[TEC-008] a hidden technology and an all-hidden group never reach the cached public read", async () => {
    const frontend = await group("Frontend");
    const secret = await group("Secret group");
    await create(frontend.id, { name: "Secret hidden tool", visible: false });
    await create(frontend.id, { name: "Shown" });
    await create(secret.id, { name: "Also hidden", visible: false });
    const stack = await service.getVisibleTechStack();
    expect(stack.groups).toEqual([
      { name: "Frontend", items: [{ name: "Shown", monogram: "S", logo: null }] },
    ]);
    const json = JSON.stringify(stack);
    for (const hidden of ["Secret hidden tool", "Secret group", "Also hidden"]) {
      expect(json).not.toContain(hidden);
    }
  });

  it("[TEC-009] group reorder rewrites positions, bumps the group order version and revalidates", async () => {
    const a = await group("A");
    const b = await group("B");
    const c = await group("C");
    const { groupsVersion } = await service.readAdminTechStack();
    revalidatedTags.length = 0;
    expect(await service.reorderGroups([c.id, a.id, b.id], groupsVersion)).toEqual({
      ok: true,
      groupsVersion: groupsVersion + 1,
    });
    expect(revalidatedTags).toEqual(["tech-stack"]);
    const after = await service.readAdminTechStack();
    expect(after.groups.map((g) => g.name)).toEqual(["C", "A", "B"]);
    expect(after.groupsVersion).toBe(groupsVersion + 1);
  });

  it("[TEC-009] a stale group order version or a mismatched group id set answers 409 and changes nothing", async () => {
    const a = await group("A");
    const b = await group("B");
    const other = await group("Other");
    const { groupsVersion } = await service.readAdminTechStack();
    await db.delete(techStackGroups).where(eq(techStackGroups.id, other.id));
    revalidatedTags.length = 0;
    expect(await service.reorderGroups([b.id, a.id], groupsVersion - 1)).toEqual(conflict);
    expect(await service.reorderGroups([b.id], groupsVersion)).toEqual(mismatch); // missing
    expect(await service.reorderGroups([b.id, a.id, UNKNOWN], groupsVersion)).toEqual(mismatch); // extra
    expect(await service.reorderGroups([b.id, b.id], groupsVersion)).toEqual(mismatch); // duplicate
    expect(await service.reorderGroups([b.id, other.id], groupsVersion)).toEqual(mismatch); // foreign
    expect(revalidatedTags).toEqual([]);
    const after = await service.readAdminTechStack();
    expect(after.groups.map((g) => g.id)).toEqual([a.id, b.id]);
    expect(after.groupsVersion).toBe(groupsVersion);
  });

  it("[TEC-009] technology reorder rewrites positions within the group, bumps its version and revalidates", async () => {
    const frontend = await group("Frontend");
    const a = await create(frontend.id, { name: "A" });
    const b = await create(frontend.id, { name: "B" });
    const c = await create(frontend.id, { name: "C" });
    const version = await groupVersion(frontend.id);
    revalidatedTags.length = 0;
    expect(await service.reorderTechnologies(frontend.id, [c.id, a.id, b.id], version)).toEqual({
      ok: true,
      groupVersion: version + 1,
    });
    expect(revalidatedTags).toEqual(["tech-stack"]);
    expect(await itemsOf(frontend.id)).toEqual([
      ["C", 0],
      ["A", 1],
      ["B", 2],
    ]);
    expect((await service.getVisibleTechStack()).groups[0]!.items.map((i) => i.name)).toEqual([
      "C",
      "A",
      "B",
    ]);
  });

  it("[TEC-009] a stale group version or a mismatched technology id set answers 409 and changes nothing", async () => {
    const frontend = await group("Frontend");
    const backend = await group("Backend & data");
    const a = await create(frontend.id, { name: "A" });
    const b = await create(frontend.id, { name: "B" });
    const foreign = await create(backend.id, { name: "Foreign" });
    const version = await groupVersion(frontend.id);
    revalidatedTags.length = 0;
    const reorder = (ids: string[], v = version) =>
      service.reorderTechnologies(frontend.id, ids, v);
    expect(await reorder([b.id, a.id], version - 1)).toEqual(conflict);
    expect(await reorder([b.id])).toEqual(mismatch); // missing
    expect(await reorder([b.id, a.id, UNKNOWN])).toEqual(mismatch); // extra
    expect(await reorder([b.id, b.id])).toEqual(mismatch); // duplicate
    expect(await reorder([b.id, foreign.id])).toEqual(mismatch); // foreign (another group's)
    expect(await service.reorderTechnologies(UNKNOWN, [a.id, b.id], 1)).toEqual({
      ok: false,
      code: "not_found",
    });
    expect(revalidatedTags).toEqual([]);
    expect(await itemsOf(frontend.id)).toEqual([
      ["A", 0],
      ["B", 1],
    ]);
    expect(await groupVersion(frontend.id)).toBe(version);
  });

  it("[TEC-009] only a save moves updated_at: reorders, a create, a move and a delete keep every other row's", async () => {
    const techStamps = async () =>
      new Map(
        (
          await db.select({ id: technologies.id, at: technologies.updatedAt }).from(technologies)
        ).map((r) => [r.id, r.at.getTime()]),
      );
    const groupStamps = async () =>
      new Map(
        (
          await db
            .select({ id: techStackGroups.id, at: techStackGroups.updatedAt })
            .from(techStackGroups)
        ).map((r) => [r.id, r.at.getTime()]),
      );
    const frontend = await group("Frontend");
    const backend = await group("Backend & data");
    const a = await create(frontend.id, { name: "A" });
    const b = await create(frontend.id, { name: "B" });
    const c = await create(frontend.id, { name: "C" });
    const d = await create(backend.id, { name: "D" });
    const groups = await groupStamps();
    const created = await techStamps();

    // A save moves the saved technology only.
    expect(
      (await service.saveTechnology(b.id, tech(frontend.id, { name: "B2" }), b.version)).ok,
    ).toBe(true);
    const afterSave = await techStamps();
    expect(afterSave.get(b.id)!).toBeGreaterThan(created.get(b.id)!);
    expect([afterSave.get(a.id), afterSave.get(c.id), afterSave.get(d.id)]).toEqual([
      created.get(a.id),
      created.get(c.id),
      created.get(d.id),
    ]);

    // Reorders rewrite positions but save nothing: no technology or group stamp moves.
    const state = await service.readAdminTechStack();
    expect(
      (
        await service.reorderTechnologies(
          frontend.id,
          [c.id, a.id, b.id],
          await groupVersion(frontend.id),
        )
      ).ok,
    ).toBe(true);
    expect((await service.reorderGroups([backend.id, frontend.id], state.groupsVersion)).ok).toBe(
      true,
    );
    expect(await techStamps()).toEqual(afterSave);
    expect(await groupStamps()).toEqual(groups);

    // A create appends and bumps the group version: no other stamp moves.
    const e = await create(frontend.id, { name: "E" });
    const afterCreate = await techStamps();
    afterCreate.delete(e.id);
    expect(afterCreate).toEqual(afterSave);
    expect(await groupStamps()).toEqual(groups);

    // A move saves the moved technology only; the old group's compaction keeps the others'.
    const moved = await service.saveTechnology(c.id, tech(backend.id, { name: "C" }), c.version);
    expect(moved.ok).toBe(true);
    const afterMove = await techStamps();
    expect(afterMove.get(c.id)!).toBeGreaterThan(afterSave.get(c.id)!);
    for (const id of [a.id, b.id, d.id]) expect(afterMove.get(id)).toBe(afterSave.get(id));
    expect(await groupStamps()).toEqual(groups);

    // A delete compacts its group without saving the others.
    expect((await service.deleteTechnology(a.id, a.version)).ok).toBe(true);
    const afterDelete = await techStamps();
    for (const id of [b.id, c.id, d.id, e.id]) expect(afterDelete.get(id)).toBe(afterMove.get(id));
    expect(await groupStamps()).toEqual(groups);

    // A group delete compacts the group order without saving the other groups.
    const third = await group("Third");
    const groupsBefore = await groupStamps();
    expect((await service.deleteGroup(backend.id, await groupVersion(backend.id))).ok).toBe(true);
    const groupsAfter = await groupStamps();
    expect([groupsAfter.get(frontend.id), groupsAfter.get(third.id)]).toEqual([
      groupsBefore.get(frontend.id),
      groupsBefore.get(third.id),
    ]);
  });

  it("[TEC-010] display settings upsert the single row from version 0, bump it and revalidate", async () => {
    const saved = await service.saveDisplaySettings(
      { autoScroll: true, showNames: false, grayscaleUntilHover: true, scrollSpeed: "fast" },
      0,
    );
    expect(saved).toEqual({
      ok: true,
      settings: {
        autoScroll: true,
        showNames: false,
        grayscaleUntilHover: true,
        scrollSpeed: "fast",
      },
      settingsVersion: 1,
    });
    expect(revalidatedTags).toEqual(["tech-stack"]);
    expect(await db.select().from(techStackSettings)).toHaveLength(1);
    expect((await service.getVisibleTechStack()).display).toEqual({
      autoScroll: true,
      showNames: false,
      grayscaleUntilHover: true,
      scrollSpeed: "fast",
    });
    const again = await service.saveDisplaySettings(
      { autoScroll: false, showNames: true, grayscaleUntilHover: false, scrollSpeed: "medium" },
      1,
    );
    expect(again.ok && again.settingsVersion).toBe(2);
  });

  it("[TEC-010] a settings save answers the values and the version it wrote, even when another save lands right after", async () => {
    const mine = {
      autoScroll: true,
      showNames: false,
      grayscaleUntilHover: true,
      scrollSpeed: "fast",
    };
    // A database whose transactions are followed at once by another tab's committed save.
    const racing = new Proxy(db, {
      get(target, prop, receiver) {
        if (prop === "transaction") {
          return async (...args: Parameters<typeof db.transaction>) => {
            const result = await target.transaction(...args);
            await target
              .update(techStackSettings)
              .set({
                showNames: true,
                scrollSpeed: "slow",
                version: sql`${techStackSettings.version} + 1`,
              })
              .where(eq(techStackSettings.id, 1));
            return result;
          };
        }
        const value = Reflect.get(target, prop, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    expect(await service.saveDisplaySettings(mine, 0, { db: racing })).toEqual({
      ok: true,
      settings: mine,
      settingsVersion: 1,
    });
    expect((await service.readAdminTechStack()).settingsVersion).toBe(2);
  });

  it("[TEC-010] a stale settings version answers version_conflict and writes nothing; a group write does not move it", async () => {
    // The row created by a group write keeps the settings version at 0.
    await group("Frontend");
    const state = await service.readAdminTechStack();
    expect([state.settingsVersion, state.groupsVersion]).toEqual([0, 1]);
    revalidatedTags.length = 0;
    const next = {
      autoScroll: true,
      showNames: true,
      grayscaleUntilHover: false,
      scrollSpeed: "slow",
    };
    expect(await service.saveDisplaySettings(next, 3)).toEqual(conflict);
    expect(revalidatedTags).toEqual([]);
    expect((await service.readAdminTechStack()).settings.autoScroll).toBe(false);
    expect((await service.saveDisplaySettings(next, 0)).ok).toBe(true);
    expect(await service.saveDisplaySettings(next, 0)).toEqual(conflict);
    expect(await service.saveDisplaySettings({ ...next, scrollSpeed: "warp" }, 1)).toMatchObject({
      ok: false,
      code: "validation_failed",
      issues: [{ path: ["scrollSpeed"] }],
    });
    // The group order version is independent of the settings version.
    expect((await service.readAdminTechStack()).groupsVersion).toBe(1);
  });

  it("[TEC-015] tech-stack is a required reference source; a missing table holds no keys", async () => {
    expect(REQUIRED_UPLOAD_KEY_SOURCES).toContain("tech-stack");
    const frontend = await group("Frontend");
    const { key, small } = logo();
    await create(frontend.id, { logoKey: key });
    expect(await techStackReferencesUploadKey(db, key)).toBe(true);
    expect(await techStackReferencesUploadKey(db, small)).toBe(true);
    expect(await techStackReferencesUploadKey(db, "uploads/2026/other-w256.webp")).toBe(false);
    expect(await isUploadKeyReferencedAnywhere(db, small)).toBe(true);
    const missing = { select: () => ({ from: MISSING_TABLE }) } as unknown as typeof db;
    expect(await techStackReferencesUploadKey(missing, key)).toBe(false);
    // Without the registered tech-stack source nothing may be deleted.
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    registerUploadKeyReferenceSource("tech-stack", null);
    expect(await isUploadKeyReferencedAnywhere(db, "uploads/2026/free-w256.webp")).toBe(true);
    registerUploadKeyReferenceSource("tech-stack", techStackReferencesUploadKey);
    log.mockRestore();
    expect(await isUploadKeyReferencedAnywhere(db, "uploads/2026/free-w256.webp")).toBe(false);
  });

  it("[TEC-015] a save replacing the logo deletes the old logo objects after the revalidation", async () => {
    const storage = createFakeStorage();
    const old = logo();
    const next = logo();
    for (const k of [old.key, old.small, next.key, next.small])
      await storage.put(k, new Uint8Array([1]), "image/webp");
    const frontend = await group("Frontend");
    const created = await create(frontend.id, { logoKey: old.key });
    events.length = 0;
    const realDelete = storage.delete.bind(storage);
    storage.delete = async (k) => {
      events.push(`delete:${k}`);
      return realDelete(k);
    };
    const saved = await service.saveTechnology(
      created.id,
      tech(frontend.id, { logoKey: next.key }),
      created.version,
      { storage },
    );
    expect(saved.ok).toBe(true);
    expect(await storage.get(old.key)).toBeNull();
    expect(await storage.get(old.small)).toBeNull();
    expect(await storage.get(next.key)).not.toBeNull();
    expect(events[0]).toBe("revalidate:tech-stack");
    expect(events.slice(1).sort()).toEqual([`delete:${old.key}`, `delete:${old.small}`].sort());
  });

  it("[TEC-015] a group delete cleans up every cascaded logo after the commit and the revalidation, except keys others hold", async () => {
    const storage = createFakeStorage();
    const first = logo();
    const second = logo();
    const sharedWithEducation = logo();
    for (const l of [first, second, sharedWithEducation]) {
      for (const k of [l.key, l.small]) await storage.put(k, new Uint8Array([1]), "image/webp");
    }
    const frontend = await group("Frontend");
    await create(frontend.id, { name: "A", logoKey: first.key });
    await create(frontend.id, { name: "B", logoKey: second.key, visible: false });
    await create(frontend.id, { name: "C", logoKey: sharedWithEducation.key, visible: false });
    const entry = await educationFeature.createEducation({
      type: "degree",
      degree: "BSc",
      institution: "Westbrook",
      location: "",
      startYear: 2019,
      endYear: 2023,
      result: "",
      logoKey: sharedWithEducation.key,
      visible: false,
    });
    expect(entry.ok).toBe(true);
    events.length = 0;
    const realDelete = storage.delete.bind(storage);
    storage.delete = async (k) => {
      // The rows are gone (committed) before any object is deleted.
      expect(await db.select().from(technologies)).toEqual([]);
      events.push(`delete:${k}`);
      return realDelete(k);
    };
    const removed = await service.deleteGroup(frontend.id, await groupVersion(frontend.id), {
      storage,
    });
    expect(removed.ok).toBe(true);
    expect(events[0]).toBe("revalidate:tech-stack");
    expect(events.slice(1).sort()).toEqual(
      [
        `delete:${first.key}`,
        `delete:${first.small}`,
        `delete:${second.key}`,
        `delete:${second.small}`,
      ].sort(),
    );
    expect([...storage.objects.keys()].sort()).toEqual(
      [sharedWithEducation.key, sharedWithEducation.small].sort(),
    );
  });

  it("[TEC-015] other features' cleanups never delete a logo a technology holds, and the reverse", async () => {
    const storage = createFakeStorage();
    const shared = logo();
    for (const k of [shared.key, shared.small])
      await storage.put(k, new Uint8Array([1]), "image/webp");
    const frontend = await group("Frontend");
    const held = await create(frontend.id, { logoKey: shared.key });
    const input = {
      type: "degree" as const,
      degree: "BSc",
      institution: "Westbrook",
      location: "",
      startYear: 2019,
      endYear: 2023,
      result: "",
      logoKey: shared.key,
      visible: false,
    };
    const entry = await educationFeature.createEducation(input);
    if (!entry.ok) throw new Error("education create failed");
    await educationFeature.deleteEducation(entry.entry.id, entry.entry.version, { storage });
    expect(await storage.get(shared.key)).not.toBeNull();
    expect(await storage.get(shared.small)).not.toBeNull();
    // The reverse: a technology delete keeps what an education entry stores.
    const again = await educationFeature.createEducation(input);
    expect(again.ok).toBe(true);
    await service.deleteTechnology(held.id, held.version, { storage });
    expect(await storage.get(shared.key)).not.toBeNull();
    expect(await storage.get(shared.small)).not.toBeNull();
    // Once nothing stores the key, the same cleanup deletes it.
    await db.delete(education);
    const last = await create(frontend.id, { logoKey: shared.key });
    await service.deleteTechnology(last.id, last.version, { storage });
    expect(storage.objects.size).toBe(0);
  });

  it("[TEC-015] cleanup is best effort: a failing lookup or unavailable storage keeps the objects and the write succeeds", async () => {
    const storage = createFakeStorage();
    const own = logo();
    await storage.put(own.key, new Uint8Array([1]), "image/webp");
    const frontend = await group("Frontend");
    const created = await create(frontend.id, { logoKey: own.key });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const saved = await service.saveTechnology(
      created.id,
      tech(frontend.id, { logoKey: null }),
      created.version,
      {
        storage,
        isReferenced: async () => {
          throw new Error("db down");
        },
      },
    );
    expect(saved.ok && saved.technology.logoKey).toBeNull();
    expect(await storage.get(own.key)).not.toBeNull();
    const again = await create(frontend.id, { name: "Second", logoKey: own.key });
    const deleted = await service.deleteGroup(frontend.id, await groupVersion(frontend.id), {
      getStorage: async () => {
        throw new Error("storage not configured");
      },
    });
    log.mockRestore();
    expect(deleted).toEqual({ ok: true, groupsVersion: expect.any(Number) });
    expect(await service.readAdminTechnology(again.id)).toBeNull();
    expect(await storage.get(own.key)).not.toBeNull();
  });
});
