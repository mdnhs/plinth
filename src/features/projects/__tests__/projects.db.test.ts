import { eq, sql } from "drizzle-orm";
import { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeStorage } from "@/features/storage/testing";
import { experience, project, projectOrder, projectSlugRedirect } from "@/server/db/schema";
import { seed } from "@/server/db/seed";
import { SAMPLE_PROJECTS, seedSample } from "@/server/db/seed-sample";
import { resetTestDb } from "@/server/db/test-helpers";
import { testDbNotReadyReason } from "@/server/db/test-ready";
import { VersionConflictError } from "@/server/errors";
import type { ProjectEditable } from "../schemas/project";

const revalidatedTags: string[] = [];
const revalidatedPaths: string[] = [];
const cacheTags: string[][] = [];
const revalidate = { fail: false };
vi.mock("next/cache", () => ({
  cacheTag: (...tags: string[]) => {
    cacheTags.push(tags);
  },
  cacheLife: () => {},
  revalidateTag: (tag: string) => {
    if (revalidate.fail) throw new Error("revalidate unavailable");
    revalidatedTags.push(tag);
  },
  revalidatePath: (path: string) => {
    revalidatedPaths.push(path);
  },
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
    await probe.query("select 1 from project limit 1");
    await probe.query("select 1 from project_order limit 1");
    await probe.query("select 1 from project_slug_redirect limit 1");
    return undefined;
  } catch {
    return "project tables missing (run `pnpm db:migrate:test`)";
  } finally {
    await probe.end().catch(() => {});
  }
}

const notReady = await notReadyReason();
if (notReady) {
  const message = `Integration tests need a prepared test branch: ${notReady}`;
  if (process.env.CI) {
    it("[PRJ-001] the test database is prepared in CI", () => {
      throw new Error(message);
    });
  } else {
    console.warn(`[skipped] ${message}`);
  }
}

const { getDb } = await import("@/server/db/client");
// The feature entry points register their upload key reference sources (profile, experience, projects).
await import("@/features/profile");
const experienceFeature = await import("@/features/experience");
await import("@/features/education");
await import("@/features/tech-stack");
await import("@/features/pages");
await import("@/features/blog");
await import("@/features/testimonials");
await import("../index");
const service = await import("../server/service");
const { emptyProjectEditable } = await import("../schemas/project");
const { ProjectNotFoundError, ProjectSlugTakenError, ProjectValidationError } =
  await import("../server/errors");
const { readPublishedProjects, readPublishedProjectBySlug } = await import("../server/queries");
const { isUploadKeyReferencedAnywhere } = await import("@/features/storage");
const { cleanupProjectMedia } = await import("../server/media");

let seq = 0;
const key = (suffix = "-w1600") => {
  seq += 1;
  return `uploads/2026/00000000-0000-4000-8000-${String(seq).padStart(12, "0")}${suffix}.webp`;
};
const COVER = "uploads/2026/00000000-0000-4000-8000-00000000c0de-w1600.webp";

function item(overrides: Partial<ProjectEditable> = {}): ProjectEditable {
  return {
    ...emptyProjectEditable(),
    slug: "skyvoya",
    name: "Skyvoya",
    role: "Lead engineer",
    category: "Web apps",
    year: 2025,
    summary: "A booking app.",
    coverKey: COVER,
    ...overrides,
  };
}

/** Creates a draft; the slug is generated from the name unless `overrides` gives one. */
const create = (overrides: Partial<ProjectEditable> = {}) =>
  service.createProjectDraft({ ...item(overrides), slug: overrides.slug });

const photo = (k: string, id: string, variants: string[] = []) => ({
  id,
  key: k,
  variants: variants.map((v) => ({ key: v, width: 480, height: 320 })),
  width: 10,
  height: 10,
  caption: "",
});

describe.skipIf(Boolean(notReady))("projects data and service", { timeout: 60_000 }, () => {
  const db = getDb();

  beforeEach(async () => {
    await resetTestDb();
    revalidatedTags.length = 0;
    revalidatedPaths.length = 0;
    cacheTags.length = 0;
  });

  afterAll(async () => {
    await (db.$client as Pool).end().catch(() => {});
  });

  it("[PRJ-001] the tables hold one project per row, unique slugs, cascading redirects and a single order row", async () => {
    const created = await create();
    const [row] = await db.select().from(project).where(eq(project.id, created.id));
    expect(row).toMatchObject({
      slug: "skyvoya",
      status: "draft",
      name: "Skyvoya",
      year: 2025,
      liveUrl: null,
      featured: false,
      stack: [],
      gallery: [],
      coverVariants: [],
      showOnHomepage: true,
      showCaseStudy: true,
      draft: null,
      version: 1,
      publishedAt: null,
    });
    await expect(
      db.insert(project).values({ slug: "skyvoya", details: emptyProjectEditable().details }),
    ).rejects.toThrow();
    await expect(
      db.execute(
        sql`insert into project (slug, status, details) values ('x', 'live', '{}'::jsonb)`,
      ),
    ).rejects.toThrow();
    await db.insert(projectSlugRedirect).values({ oldSlug: "old", projectId: created.id });
    await db.delete(project).where(eq(project.id, created.id));
    expect(await db.select().from(projectSlugRedirect)).toEqual([]);
    await expect(
      db.execute(sql`insert into project_order (id, version) values (2, 1)`),
    ).rejects.toThrow();
    const indexes = await db.execute<{ indexdef: string }>(
      sql`select indexdef from pg_indexes where tablename = 'project' and indexname = 'project_status_position_idx'`,
    );
    expect(indexes.rows[0]?.indexdef).toContain('(status, "position")');
  });

  it("[PRJ-002] public reads are tagged projects and return only published rows in position order", async () => {
    expect(await service.getPublishedProjects()).toEqual([]);
    expect(await service.getPublishedProjectBySlug("skyvoya")).toBeNull();
    expect(cacheTags.flat()).toContain("projects");
    const a = await create({ name: "Skyvoya" });
    const b = await create({ name: "Tripwell" });
    const c = await create({ name: "Canvasly" });
    await service.publishProject(c.id, item({ slug: c.editing.slug, name: "Canvasly" }), c.version);
    await service.publishProject(a.id, item({ slug: a.editing.slug }), a.version);
    // b stays a draft: never public.
    expect((await service.getPublishedProjects()).map((p) => p.slug)).toEqual([
      "skyvoya",
      "canvasly",
    ]);
    expect(await service.getPublishedProjectBySlug(b.editing.slug)).toBeNull();
    // Draft values of a published row never leak.
    const published = (await service.readAdminProject(a.id))!;
    await service.saveProjectDraft(a.id, item({ name: "Secret draft name" }), published.version);
    const after = await service.getPublishedProjectBySlug("skyvoya");
    expect(after && "name" in after ? after.name : null).toBe("Skyvoya");
    expect(JSON.stringify(await service.getPublishedProjects())).not.toContain("Secret draft name");
  });

  it("[PRJ-002] the default seed creates no projects; the four sample projects come only from the sample seed", async () => {
    await seed(db);
    expect(await db.select().from(project)).toEqual([]);
    await seedSample(db);
    expect(SAMPLE_PROJECTS.map((p) => p.name)).toEqual([
      "Skyvoya",
      "Tripwell",
      "Canvasly",
      "Basketly",
    ]);
    expect(SAMPLE_PROJECTS.map((p) => p.category)).toEqual([
      "Web apps",
      "Platforms",
      "Plugins",
      "Dashboards",
    ]);
    const rows = await db.select().from(project);
    expect(rows).toHaveLength(4);
    expect(
      rows.every((r) => r.status === "published" && r.coverKey && r.coverVariants.length === 3),
    ).toBe(true);
    expect(rows.filter((r) => r.gallery.length > 0)).toHaveLength(1);
    // Idempotent.
    await seedSample(db);
    expect(await db.select().from(project)).toHaveLength(4);
  });

  it("[PRJ-002] public reads return an empty list or null when the table is missing", async () => {
    const missing = {
      select: () => {
        throw Object.assign(new Error('relation "project" does not exist'), { code: "42P01" });
      },
    } as unknown as typeof db;
    expect(await readPublishedProjects(missing)).toEqual([]);
    expect(await readPublishedProjectBySlug(missing, "skyvoya")).toBeNull();
  });

  it("[PRJ-003] a draft save writes only the draft, bumps the version and revalidates nothing", async () => {
    const created = await create();
    const saved = await service.saveProjectDraft(
      created.id,
      item({ name: "Skyvoya 2" }),
      created.version,
    );
    expect(saved).toMatchObject({ version: created.version + 1, hasDraft: true });
    expect(saved.editing.name).toBe("Skyvoya 2");
    const [row] = await db.select().from(project).where(eq(project.id, created.id));
    expect(row!.name).toBe("Skyvoya");
    expect(row!.draft?.name).toBe("Skyvoya 2");
    expect(row!.draftUpdatedAt).toBeInstanceOf(Date);
    expect(revalidatedTags).toEqual([]);
  });

  it("[PRJ-030] admin list rows carry the published slug and visibility next to the draft values", async () => {
    const created = await create();
    const live = await service.publishProject(
      created.id,
      item({ featured: true }),
      created.version,
    );
    await service.saveProjectDraft(
      created.id,
      item({ slug: "skyvoya-2", featured: false, showOnHomepage: false }),
      live.version,
    );
    const [row] = (await service.readAdminProjectList()).items;
    expect(row!.editing).toMatchObject({ slug: "skyvoya-2", showOnHomepage: false });
    expect(row!.published).toEqual({
      slug: "skyvoya",
      featured: true,
      showOnHomepage: true,
      showCaseStudy: true,
    });
  });

  it("[PRJ-038] the editor context lists used categories, stack suggestions and the other featured projects", async () => {
    const a = await create({ name: "Alpha", category: "Web apps", stack: ["Next.js", "Konva"] });
    await service.publishProject(
      a.id,
      item({
        name: "Alpha",
        slug: "alpha",
        featured: true,
        category: "Web apps",
        stack: ["Next.js", "Konva"],
      }),
      a.version,
    );
    await create({ name: "Beta", category: "Plugins", stack: ["Next.js"] });
    const c = await create({ name: "Gamma", category: "" });
    const context = await service.readProjectEditorContext(c.id);
    expect(context.categories).toEqual(["Web apps", "Plugins"]);
    expect(context.stackPool).toEqual(["Next.js", "Konva"]);
    expect(context.featuredOthers).toBe(1);
    expect((await service.readProjectEditorContext(a.id)).featuredOthers).toBe(0);
    expect((await service.readProjectEditorContext(null)).storage).toEqual({
      configured: expect.any(Boolean),
      publicBaseUrl: null,
    });
  });

  it("[PRJ-003] a stale draft save is a version conflict and writes nothing", async () => {
    const created = await create();
    await service.saveProjectDraft(created.id, item({ name: "First" }), created.version);
    await expect(
      service.saveProjectDraft(created.id, item({ name: "Second" }), created.version),
    ).rejects.toBeInstanceOf(VersionConflictError);
    expect((await service.readAdminProject(created.id))!.editing.name).toBe("First");
    await expect(
      service.saveProjectDraft("00000000-0000-4000-8000-000000000000", item(), 1),
    ).rejects.toBeInstanceOf(ProjectNotFoundError);
  });

  it("[PRJ-003] creating a project inserts a draft at the end of the order with a unique slug", async () => {
    const a = await create({ name: "Skyvoya" });
    const b = await create({ name: "Tripwell" });
    const c = await create({ name: "Skyvoya" });
    expect([a.editing.slug, b.editing.slug, c.editing.slug]).toEqual([
      "skyvoya",
      "tripwell",
      "skyvoya-2",
    ]);
    expect([a.status, b.status, c.status]).toEqual(["draft", "draft", "draft"]);
    expect([a.position, b.position, c.position]).toEqual([0, 1, 2]);
    const list = await service.readAdminProjectList();
    expect(list.items.map((i) => i.id)).toEqual([a.id, b.id, c.id]);
    expect(revalidatedTags).toEqual([]);
  });

  it("[PRJ-004] publishing copies the payload, clears the draft, revalidates and the next read sees it", async () => {
    const created = await create();
    const drafted = await service.saveProjectDraft(
      created.id,
      item({ name: "Draft" }),
      created.version,
    );
    const published = await service.publishProject(
      created.id,
      item({ name: "Skyvoya", impact: "Conversion up 18%", stack: ["Next.js"], featured: true }),
      drafted.version,
    );
    expect(published).toMatchObject({
      status: "published",
      hasDraft: false,
      version: drafted.version + 1,
    });
    expect(published.publishedAt).toBeInstanceOf(Date);
    expect(revalidatedTags).toEqual(["projects", "profile"]);
    expect(revalidatedPaths).toEqual(["/projects/[slug]"]);
    const [read] = await service.getPublishedProjects();
    expect(read).toMatchObject({
      name: "Skyvoya",
      impact: "Conversion up 18%",
      stack: ["Next.js"],
      featured: true,
    });
    const [row] = await db.select().from(project).where(eq(project.id, created.id));
    expect(row!.draft).toBeNull();
  });

  it("[PRJ-004] publishing refuses a project that fails the blocking checks and changes nothing public", async () => {
    const created = await service.createProjectDraft({ ...emptyProjectEditable(), slug: "empty" });
    const error = await service
      .publishProject(created.id, { ...emptyProjectEditable(), slug: "empty" }, created.version)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ProjectValidationError);
    expect(
      (error as InstanceType<typeof ProjectValidationError>).issues.map((i) => i.path[0]).sort(),
    ).toEqual(["coverKey", "name", "role", "summary", "year"]);
    expect(revalidatedTags).toEqual([]);
    expect(await service.getPublishedProjects()).toEqual([]);
  });

  it("[PRJ-004] a stale publish is a version conflict and changes nothing public", async () => {
    const created = await create();
    await service.saveProjectDraft(created.id, item(), created.version);
    await expect(
      service.publishProject(created.id, item(), created.version),
    ).rejects.toBeInstanceOf(VersionConflictError);
    expect(revalidatedTags).toEqual([]);
    expect(await service.getPublishedProjects()).toEqual([]);
  });

  it("[PRJ-005] discard clears the draft with a version check and revalidates nothing", async () => {
    const created = await create();
    const pub = await service.publishProject(created.id, item(), created.version);
    const drafted = await service.saveProjectDraft(
      created.id,
      item({ name: "Changed" }),
      pub.version,
    );
    revalidatedTags.length = 0;
    await expect(service.discardProjectDraft(created.id, pub.version)).rejects.toBeInstanceOf(
      VersionConflictError,
    );
    const discarded = await service.discardProjectDraft(created.id, drafted.version);
    expect(discarded).toMatchObject({ hasDraft: false, version: drafted.version + 1 });
    expect(discarded.editing.name).toBe("Skyvoya");
    expect(revalidatedTags).toEqual([]);
  });

  it("[PRJ-005] move to drafts unpublishes keeping the content and revalidates", async () => {
    const created = await create();
    const pub = await service.publishProject(created.id, item(), created.version);
    revalidatedTags.length = 0;
    const moved = await service.unpublishProject(created.id, pub.version);
    expect(moved.status).toBe("draft");
    expect(moved.editing.name).toBe("Skyvoya");
    expect(revalidatedTags).toEqual(["projects", "profile"]);
    expect(await service.getPublishedProjects()).toEqual([]);
    await expect(service.unpublishProject(created.id, pub.version)).rejects.toBeInstanceOf(
      VersionConflictError,
    );
  });

  it("[PRJ-005] duplicate creates a draft copy below the original with a new slug and (copy) in the name", async () => {
    const first = await create({ name: "Skyvoya" });
    const second = await create({ name: "Tripwell" });
    await service.publishProject(first.id, item({ coverKey: COVER }), first.version);
    revalidatedTags.length = 0;
    const copy = await service.duplicateProject(first.id);
    expect(copy.status).toBe("draft");
    expect(copy.editing).toMatchObject({
      slug: "skyvoya-2",
      name: "Skyvoya (copy)",
      coverKey: COVER,
    });
    const list = await service.readAdminProjectList();
    expect(list.items.map((i) => i.id)).toEqual([first.id, copy.id, second.id]);
    expect(revalidatedTags).toEqual([]);
    const long = await create({ name: "x".repeat(60) });
    expect((await service.duplicateProject(long.id)).editing.name).toBe(`${"x".repeat(53)} (copy)`);
    await expect(
      service.duplicateProject("00000000-0000-4000-8000-000000000000"),
    ).rejects.toBeInstanceOf(ProjectNotFoundError);
  });

  it("[PRJ-005] delete removes the row, is version checked and revalidates", async () => {
    const created = await create();
    const pub = await service.publishProject(created.id, item(), created.version);
    await expect(service.deleteProject(created.id, created.version)).rejects.toBeInstanceOf(
      VersionConflictError,
    );
    revalidatedTags.length = 0;
    await service.deleteProject(created.id, pub.version, { storage: createFakeStorage() });
    expect(await service.readAdminProject(created.id)).toBeNull();
    expect(revalidatedTags).toEqual(["projects", "profile"]);
    expect(await service.getPublishedProjects()).toEqual([]);
  });

  it("[PRJ-007] stack suggestions come from the other projects, most used first", async () => {
    const a = await create({ name: "A", stack: ["React", "Postgres"] });
    await create({ name: "B", stack: ["react", "Next.js"] });
    const c = await create({ name: "C", stack: ["Next.js", "React", "Go"] });
    // C's draft counts, not its committed columns; case variants are one item (the first spelling seen).
    await service.saveProjectDraft(
      c.id,
      item({ slug: c.editing.slug, name: "C", stack: ["React", "Go"] }),
      c.version,
    );
    expect(await service.getStackSuggestions()).toEqual(["React", "Go", "Next.js", "Postgres"]);
    expect(await service.getStackSuggestions({ excludeId: a.id })).toEqual([
      "react",
      "Go",
      "Next.js",
    ]);
  });

  it("[PRJ-008] a published slug change stores a redirect and the old slug resolves to the new one", async () => {
    const created = await create();
    const v1 = await service.publishProject(created.id, item({ slug: "skyvoya" }), created.version);
    const v2 = await service.publishProject(created.id, item({ slug: "skyvoya-app" }), v1.version);
    await service.publishProject(created.id, item({ slug: "skyvoya-travel" }), v2.version);
    expect(await service.getPublishedProjectBySlug("skyvoya")).toEqual({
      redirectTo: "skyvoya-travel",
    });
    expect(await service.getPublishedProjectBySlug("skyvoya-app")).toEqual({
      redirectTo: "skyvoya-travel",
    });
    const current = await service.getPublishedProjectBySlug("skyvoya-travel");
    expect(current && "slug" in current ? current.slug : null).toBe("skyvoya-travel");
    expect(await service.getPublishedProjectBySlug("nope")).toBeNull();
    // A slug change of a never-published draft stores no redirect.
    const draft = await create({ name: "Tripwell" });
    await service.publishProject(
      draft.id,
      item({ slug: "tripwell-renamed", name: "Tripwell" }),
      draft.version,
    );
    expect(await service.getPublishedProjectBySlug("tripwell")).toBeNull();
  });

  it("[PRJ-008] a live slug wins: publishing an old slug deletes that redirect", async () => {
    const a = await create({ name: "Skyvoya" });
    const a1 = await service.publishProject(a.id, item({ slug: "skyvoya" }), a.version);
    await service.publishProject(a.id, item({ slug: "skyvoya-travel" }), a1.version);
    expect(await service.getPublishedProjectBySlug("skyvoya")).toEqual({
      redirectTo: "skyvoya-travel",
    });
    const b = await create({ name: "Other", slug: "other" });
    await service.publishProject(b.id, item({ slug: "skyvoya", name: "Other" }), b.version);
    const live = await service.getPublishedProjectBySlug("skyvoya");
    expect(live && "name" in live ? live.name : null).toBe("Other");
    expect(
      await db.select().from(projectSlugRedirect).where(eq(projectSlugRedirect.oldSlug, "skyvoya")),
    ).toEqual([]);
  });

  it("[PRJ-008] generated slugs avoid live, draft and old slugs; a taken live slug is refused", async () => {
    const a = await create({ name: "Skyvoya" });
    const a1 = await service.publishProject(a.id, item({ slug: "skyvoya" }), a.version);
    await service.publishProject(a.id, item({ slug: "skyvoya-travel" }), a1.version);
    const b = await create({ name: "Tripwell" });
    await service.saveProjectDraft(b.id, item({ slug: "skyvoya-2", name: "Tripwell" }), b.version);
    // "skyvoya" is an old slug and "skyvoya-2" a draft slug: the next generated one is "skyvoya-3".
    expect((await create({ name: "Skyvoya" })).editing.slug).toBe("skyvoya-3");
    await expect(create({ name: "X", slug: "skyvoya-travel" })).rejects.toBeInstanceOf(
      ProjectSlugTakenError,
    );
    const c = await create({ name: "Canvasly" });
    await expect(
      service.publishProject(c.id, item({ slug: "skyvoya-travel", name: "Canvasly" }), c.version),
    ).rejects.toBeInstanceOf(ProjectSlugTakenError);
  });

  it("[PRJ-081] reorder and duplicate leave the other projects' updatedAt (the Saved time) as it was", async () => {
    const stamps = async () =>
      new Map(
        (await db.select({ id: project.id, at: project.updatedAt }).from(project)).map((r) => [
          r.id,
          r.at.getTime(),
        ]),
      );
    const a = await create({ name: "A" });
    const b = await create({ name: "B" });
    const c = await create({ name: "C" });
    const before = await stamps();
    const list = await service.readAdminProjectList();
    await service.reorderProjects([c.id, a.id, b.id], list.orderVersion);
    expect(await stamps()).toEqual(before);
    // The copy goes right below its source: the projects after it move down a place.
    const copy = await service.duplicateProject(c.id);
    const after = await stamps();
    after.delete(copy.id);
    expect(after).toEqual(before);
  });

  it("[PRJ-009] reorder rewrites positions, bumps the order version and revalidates", async () => {
    const a = await create({ name: "A" });
    const b = await create({ name: "B" });
    const c = await create({ name: "C" });
    const before = await service.readAdminProjectList();
    revalidatedTags.length = 0;
    const result = await service.reorderProjects([c.id, a.id, b.id], before.orderVersion);
    expect(result.orderVersion).toBe(before.orderVersion + 1);
    expect(revalidatedTags).toEqual(["projects", "profile"]);
    expect((await service.readAdminProjectList()).items.map((i) => i.id)).toEqual([
      c.id,
      a.id,
      b.id,
    ]);
    const [order] = await db.select().from(projectOrder);
    expect(order!.version).toBe(result.orderVersion);
  });

  it("[PRJ-009] a stale order version or a mismatched id set is a conflict and changes nothing", async () => {
    const a = await create({ name: "A" });
    const b = await create({ name: "B" });
    const { orderVersion } = await service.readAdminProjectList();
    revalidatedTags.length = 0;
    await expect(service.reorderProjects([b.id, a.id], orderVersion - 1)).rejects.toBeInstanceOf(
      VersionConflictError,
    );
    await expect(service.reorderProjects([b.id], orderVersion)).rejects.toBeInstanceOf(
      VersionConflictError,
    );
    await expect(
      service.reorderProjects([b.id, "00000000-0000-4000-8000-000000000000"], orderVersion),
    ).rejects.toBeInstanceOf(VersionConflictError);
    expect(revalidatedTags).toEqual([]);
    const after = await service.readAdminProjectList();
    expect(after.items.map((i) => i.id)).toEqual([a.id, b.id]);
    expect(after.orderVersion).toBe(orderVersion);
  });

  it("[PRJ-013] publishing without a photo or details image deletes its objects unless something still uses them", async () => {
    const storage = createFakeStorage();
    const p1 = key("-w1600");
    const p1v = key("-w480");
    const inDetails = key("-w960");
    const shared = key("-w1600");
    for (const k of [p1, p1v, inDetails, shared])
      await storage.put(k, new Uint8Array([1]), "image/webp");
    const details = {
      type: "doc" as const,
      content: [
        {
          type: "image" as const,
          attrs: { src: inDetails, alt: "x", width: 10, height: 10, decorative: false },
        },
      ],
    };
    const target = await create({ gallery: [photo(p1, "p1", [p1v])], details, ogImageKey: shared });
    const first = await service.publishProject(
      target.id,
      item({ gallery: [photo(p1, "p1", [p1v])], details, ogImageKey: shared }),
      target.version,
      { storage },
    );
    await create({ name: "Other", ogImageKey: shared });
    await service.publishProject(target.id, item({ ogImageKey: null }), first.version, { storage });
    expect(await storage.get(p1)).toBeNull();
    expect(await storage.get(p1v)).toBeNull();
    expect(await storage.get(inDetails)).toBeNull();
    expect(await storage.get(shared)).not.toBeNull();
  });

  it("[PRJ-013] a publish and a delete remove media only after the projects revalidation", async () => {
    const storage = createFakeStorage();
    // Each delete records whether `projects` had already been revalidated by the write that caused it.
    const revalidatedAtDelete: boolean[] = [];
    const remove = storage.delete.bind(storage);
    storage.delete = async (k: string) => {
      revalidatedAtDelete.push(revalidatedTags.includes("projects"));
      return remove(k);
    };
    const first = key("-w1600");
    const second = key("-w1600");
    for (const k of [first, second]) await storage.put(k, new Uint8Array([1]), "image/webp");
    const target = await create({ ogImageKey: first });
    const published = await service.publishProject(
      target.id,
      item({ ogImageKey: first }),
      target.version,
      { storage },
    );
    revalidatedTags.length = 0;
    const republished = await service.publishProject(
      target.id,
      item({ ogImageKey: second }),
      published.version,
      { storage },
    );
    expect(await storage.get(first)).toBeNull();
    revalidatedTags.length = 0;
    await service.deleteProject(target.id, republished.version, { storage });
    expect(await storage.get(second)).toBeNull();
    expect(revalidatedAtDelete.length).toBeGreaterThanOrEqual(2);
    expect(revalidatedAtDelete.every(Boolean)).toBe(true);
  });

  it("[PRJ-013] a draft save keeps a key the published copy uses and deletes a dropped draft-only key", async () => {
    const storage = createFakeStorage();
    const live = key("-w1600");
    const draftOnly = key("-w1600");
    for (const k of [live, draftOnly]) await storage.put(k, new Uint8Array([1]), "image/webp");
    const target = await create({ gallery: [photo(live, "p1")] });
    const published = await service.publishProject(
      target.id,
      item({ gallery: [photo(live, "p1")] }),
      target.version,
      {
        storage,
      },
    );
    const withDraft = await service.saveProjectDraft(
      target.id,
      item({ gallery: [photo(live, "p1"), photo(draftOnly, "p2")] }),
      published.version,
      { storage },
    );
    await service.saveProjectDraft(target.id, item({ gallery: [] }), withDraft.version, {
      storage,
    });
    expect(await storage.get(live)).not.toBeNull();
    expect(await storage.get(draftOnly)).toBeNull();
  });

  it("[PRJ-013] discarding a draft deletes its draft-only cover and keeps the published one", async () => {
    const storage = createFakeStorage();
    const live = key("-w1600");
    const draftOnly = key("-w1600");
    for (const k of [live, draftOnly]) await storage.put(k, new Uint8Array([1]), "image/webp");
    const target = await create({ coverKey: live });
    const published = await service.publishProject(
      target.id,
      item({ coverKey: live }),
      target.version,
      { storage },
    );
    const drafted = await service.saveProjectDraft(
      target.id,
      item({ coverKey: draftOnly }),
      published.version,
      {
        storage,
      },
    );
    await service.discardProjectDraft(target.id, drafted.version, { storage });
    expect(await storage.get(draftOnly)).toBeNull();
    expect(await storage.get(live)).not.toBeNull();
  });

  it("[PRJ-013] delete removes the project's objects except keys another project or an Experience role stores", async () => {
    const storage = createFakeStorage();
    const own = key("-w1600");
    const ownVariant = key("-w960");
    const sharedWithProject = key("-w1600");
    const sharedWithRole = key("-w1600");
    for (const k of [own, ownVariant, sharedWithProject, sharedWithRole]) {
      await storage.put(k, new Uint8Array([1]), "image/webp");
    }
    const target = await create({
      coverKey: own,
      coverVariants: [{ key: ownVariant, width: 960, height: 640 }],
      gallery: [photo(sharedWithProject, "p1"), photo(sharedWithRole, "p2")],
    });
    await create({ name: "Other", coverKey: sharedWithProject });
    await experienceFeature.createExperienceDraft({
      ...experienceFeature.emptyExperienceEditable(),
      slug: undefined,
      company: "Acme",
      gallery: [photo(sharedWithRole, "r1")],
    });
    await service.deleteProject(target.id, target.version, { storage });
    expect(await storage.get(own)).toBeNull();
    expect(await storage.get(ownVariant)).toBeNull();
    expect(await storage.get(sharedWithProject)).not.toBeNull();
    expect(await storage.get(sharedWithRole)).not.toBeNull();
  });

  it("[PRJ-013] an Experience cleanup never deletes a key a project holds", async () => {
    const storage = createFakeStorage();
    const shared = key("-w1600");
    await storage.put(shared, new Uint8Array([1]), "image/webp");
    await create({ coverKey: shared });
    expect(await isUploadKeyReferencedAnywhere(db, shared)).toBe(true);
    const role = await experienceFeature.createExperienceDraft({
      ...experienceFeature.emptyExperienceEditable(),
      slug: undefined,
      company: "Acme",
      gallery: [photo(shared, "r1")],
    });
    await experienceFeature.deleteExperience(role.id, role.version, { storage });
    expect(await storage.get(shared)).not.toBeNull();
    // Once no project stores it, the same cleanup deletes it.
    await db.delete(project);
    const again = await experienceFeature.createExperienceDraft({
      ...experienceFeature.emptyExperienceEditable(),
      slug: undefined,
      company: "Acme",
      gallery: [photo(shared, "r1")],
    });
    await experienceFeature.deleteExperience(again.id, again.version, { storage });
    expect(await storage.get(shared)).toBeNull();
  });

  it("[PRJ-013] cleanup is best effort: a failing lookup or unavailable storage keeps the objects and the write succeeds", async () => {
    const storage = createFakeStorage();
    const own = key("-w1600");
    await storage.put(own, new Uint8Array([1]), "image/webp");
    const target = await create({ coverKey: own });
    const published = await service.publishProject(
      target.id,
      item({ coverKey: own }),
      target.version,
      { storage },
    );
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const republished = await service.publishProject(
      target.id,
      item({ coverKey: COVER }),
      published.version,
      {
        storage,
        isReferenced: async () => {
          throw new Error("db down");
        },
      },
    );
    expect(republished.editing.coverKey).toBe(COVER);
    expect(await storage.get(own)).not.toBeNull();
    await service.deleteProject(target.id, republished.version, {
      getStorage: async () => {
        throw new Error("storage not configured");
      },
    });
    log.mockRestore();
    expect(await service.readAdminProject(target.id)).toBeNull();
  });

  it("[PRJ-023] bulk runs each item on its own and revalidates once when any item changed", async () => {
    const ok = await create({ name: "Ready" });
    const stale = await create({ name: "Stale" });
    const failing = await service.createProjectDraft({ ...emptyProjectEditable(), slug: "empty" });
    const { results } = await service.bulkProjects("publish", [
      { id: ok.id, version: ok.version },
      { id: stale.id, version: stale.version + 3 },
      { id: failing.id, version: failing.version },
      { id: "00000000-0000-4000-8000-000000000000", version: 1 },
    ]);
    expect(results.map((r) => [r.id, r.ok, r.ok ? r.version : r.code])).toEqual([
      [ok.id, true, ok.version + 1],
      [stale.id, false, "version_conflict"],
      [failing.id, false, "validation_failed"],
      ["00000000-0000-4000-8000-000000000000", false, "not_found"],
    ]);
    expect(revalidatedTags).toEqual(["projects", "profile"]);
    expect((await service.getPublishedProjects()).map((p) => p.name)).toEqual(["Ready"]);
  });

  it("[PRJ-008] a never-published draft's slug column follows its draft slug, so its first slug is freed", async () => {
    const a = await create({ name: "Skyvoya" });
    expect(a.editing.slug).toBe("skyvoya");
    await service.saveProjectDraft(a.id, item({ slug: "skyvoya-test" }), a.version);
    const [row] = await db.select().from(project).where(eq(project.id, a.id));
    expect(row!.slug).toBe("skyvoya-test");
    // "skyvoya" is free again: another project publishes it.
    const b = await create({ name: "Tripwell" });
    const published = await service.publishProject(
      b.id,
      item({ slug: "skyvoya", name: "Tripwell" }),
      b.version,
    );
    expect(published.editing.slug).toBe("skyvoya");
    // A draft slug another project holds live leaves the column as it is; the draft keeps the wish.
    const a2 = (await service.readAdminProject(a.id))!;
    const saved = await service.saveProjectDraft(a.id, item({ slug: "skyvoya" }), a2.version);
    expect(saved.editing.slug).toBe("skyvoya");
    const [kept] = await db.select().from(project).where(eq(project.id, a.id));
    expect(kept!.slug).toBe("skyvoya-test");
  });

  it("[PRJ-008] a published project's live slug stays until the next publish", async () => {
    const a = await create({ name: "Skyvoya" });
    const live = await service.publishProject(a.id, item(), a.version);
    await service.saveProjectDraft(a.id, item({ slug: "skyvoya-travel" }), live.version);
    const [row] = await db.select().from(project).where(eq(project.id, a.id));
    expect(row!.slug).toBe("skyvoya");
    expect(row!.draft?.slug).toBe("skyvoya-travel");
  });

  /** A db whose `n`th transaction rejects with `error` and counts every transaction it is asked for. */
  function failingNth(n: number, error: unknown) {
    const calls = { transactions: 0 };
    const flaky = new Proxy(db, {
      get(target, prop, receiver) {
        if (prop === "transaction") {
          return (...args: Parameters<typeof db.transaction>) => {
            calls.transactions += 1;
            if (calls.transactions === n) return Promise.reject(error);
            return target.transaction(...args);
          };
        }
        const value = Reflect.get(target, prop, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    return { flaky, calls };
  }

  it("[PRJ-023] an unexpected database error on one bulk item fails that item only; earlier items keep their results and cleanup", async () => {
    const storage = createFakeStorage();
    const own = key("-w1600");
    await storage.put(own, new Uint8Array([1]), "image/webp");
    const a = await create({ name: "First", coverKey: own });
    const b = await create({ name: "Second" });
    const c = await create({ name: "Third" });
    // The second item's write fails with a server error (a SQLSTATE that is not a connection problem).
    const { flaky } = failingNth(2, Object.assign(new Error("check violation"), { code: "23514" }));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { results } = await service.bulkProjects(
      "delete",
      [
        { id: a.id, version: a.version },
        { id: b.id, version: b.version },
        { id: c.id, version: c.version },
      ],
      { db: flaky, storage },
    );
    log.mockRestore();
    expect(results).toEqual([
      { id: a.id, ok: true, version: null },
      { id: b.id, ok: false, code: "internal" },
      { id: c.id, ok: true, version: null },
    ]);
    expect(revalidatedTags).toEqual(["projects", "profile"]);
    // The first item's cover was cleaned up although a later item failed.
    expect(await storage.get(own)).toBeNull();
    expect((await service.readAdminProjectList()).items.map((i) => i.id)).toEqual([b.id]);
  });

  it("[PRJ-023] after a connection error bulk stops contacting the database, fails the rest as internal and still revalidates", async () => {
    const storage = createFakeStorage();
    const own = key("-w1600");
    await storage.put(own, new Uint8Array([1]), "image/webp");
    const a = await create({ name: "First", coverKey: own });
    const b = await create({ name: "Second" });
    const c = await create({ name: "Third" });
    const d = await create({ name: "Fourth" });
    const { flaky, calls } = failingNth(2, new Error("Connection terminated unexpectedly"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { results } = await service.bulkProjects(
      "delete",
      [a, b, c, d].map((p) => ({ id: p.id, version: p.version })),
      { db: flaky, storage },
    );
    log.mockRestore();
    expect(results).toEqual([
      { id: a.id, ok: true, version: null },
      { id: b.id, ok: false, code: "internal" },
      { id: c.id, ok: false, code: "internal" },
      { id: d.id, ok: false, code: "internal" },
    ]);
    // Items 3 and 4 never asked the database for a transaction.
    expect(calls.transactions).toBe(2);
    // The first item's delete is public: the caches are still refreshed.
    expect(revalidatedTags).toEqual(["projects", "profile"]);
    expect((await service.readAdminProjectList()).items.map((i) => i.id)).toEqual([
      b.id,
      c.id,
      d.id,
    ]);
  });

  it("[PRJ-023] a failed revalidation after bulk still answers the per-item results and skips media cleanup", async () => {
    const storage = createFakeStorage();
    const own = key("-w1600");
    await storage.put(own, new Uint8Array([1]), "image/webp");
    const a = await create({ name: "First", coverKey: own });
    const stale = await create({ name: "Stale" });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    revalidate.fail = true;
    try {
      const answer = await service.bulkProjects(
        "delete",
        [
          { id: a.id, version: a.version },
          { id: stale.id, version: stale.version + 1 },
        ],
        { storage },
      );
      expect(answer).toEqual({
        results: [
          { id: a.id, ok: true, version: null },
          { id: stale.id, ok: false, code: "version_conflict" },
        ],
        revalidated: false,
      });
    } finally {
      revalidate.fail = false;
      log.mockRestore();
    }
    // No delete while the public caches may still show the project.
    expect(await storage.get(own)).not.toBeNull();
  });

  it("[PRJ-013] media cleanup checks references on the injected database", async () => {
    const storage = createFakeStorage();
    const own = key("-w1600");
    await storage.put(own, new Uint8Array([1]), "image/webp");
    // A database whose reads fail: the lookup counts as referenced, so the object is kept. With `getDb()` (the test
    // database, where nothing references the key) it would have been deleted.
    const broken = {
      select: () => {
        throw new Error("db down");
      },
    } as unknown as typeof db;
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await cleanupProjectMedia([own], new Set(), { db: broken, storage });
    log.mockRestore();
    expect(await storage.get(own)).not.toBeNull();
    await cleanupProjectMedia([own], new Set(), { db, storage });
    expect(await storage.get(own)).toBeNull();
  });

  it("[PRJ-002] the sample seed skips projects on a database without the project table and seeds the rest", async () => {
    const missingProjects = new Proxy(db, {
      get(target, prop, receiver) {
        if (prop === "select") {
          return (...args: Parameters<typeof db.select>) => {
            const builder = target.select(...args);
            const from = builder.from.bind(builder);
            return Object.assign(builder, {
              from: (table: unknown) => {
                if (table === project) {
                  throw new Error("Failed query", {
                    cause: Object.assign(new Error('relation "project" does not exist'), {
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
    await seedSample(missingProjects);
    warn.mockRestore();
    expect(await db.select().from(project)).toEqual([]);
    expect((await db.select().from(experience)).length).toBeGreaterThan(0);
  });
});
