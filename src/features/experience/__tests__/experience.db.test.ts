import { eq, sql } from "drizzle-orm";
import { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeStorage } from "@/features/storage/testing";
import { VersionConflictError } from "@/server/errors";
import {
  experience,
  experienceOrder,
  experienceSlugRedirect,
  profile,
  siteSettings,
} from "@/server/db/schema";
import { seed } from "@/server/db/seed";
import { SAMPLE_EXPERIENCE, SAMPLE_PROFILE, seedSample } from "@/server/db/seed-sample";
import { resetTestDb } from "@/server/db/test-helpers";
import { testDbNotReadyReason } from "@/server/db/test-ready";
import type { ExperienceEditable } from "../schemas/experience";

const revalidatedTags: string[] = [];
const cacheTags: string[][] = [];
const cacheLives: string[] = [];
vi.mock("next/cache", () => ({
  cacheTag: (...tags: string[]) => {
    cacheTags.push(tags);
  },
  cacheLife: (profileName: string) => {
    cacheLives.push(profileName);
  },
  revalidateTag: (tag: string) => {
    revalidatedTags.push(tag);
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
    await probe.query("select 1 from experience limit 1");
    await probe.query("select 1 from experience_order limit 1");
    await probe.query("select 1 from experience_slug_redirect limit 1");
    return undefined;
  } catch {
    return "experience tables missing (run `pnpm db:migrate:test`)";
  } finally {
    await probe.end().catch(() => {});
  }
}

const notReady = await notReadyReason();
if (notReady) {
  const message = `Integration tests need a prepared test branch: ${notReady}`;
  if (process.env.CI) {
    it("[EXP-001] the test database is prepared in CI", () => {
      throw new Error(message);
    });
  } else {
    console.warn(`[skipped] ${message}`);
  }
}

const { getDb } = await import("@/server/db/client");
// The feature entry points register their upload key reference sources (profile, experience, projects; settings is
// built in). Every required source must be registered before any object is deleted (PRJ-013).
const { isUploadKeyReferenced, processUploadedProfileMedia } = await import("@/features/profile");
await import("@/features/projects");
await import("@/features/education");
await import("@/features/tech-stack");
await import("@/features/pages");
await import("@/features/blog");
await import("@/features/testimonials");
await import("../index");
const service = await import("../server/service");
const { isExperienceUploadKeyReferenced } = await import("../server/queries");
const { emptyExperienceEditable } = await import("../schemas/experience");
const { ExperienceNotFoundError, SlugTakenError } = await import("../server/errors");

let seq = 0;
const key = (suffix = "-w1600") => {
  seq += 1;
  return `uploads/2026/00000000-0000-4000-8000-${String(seq).padStart(12, "0")}${suffix}.webp`;
};

function role(overrides: Partial<ExperienceEditable> = {}): ExperienceEditable {
  return {
    ...emptyExperienceEditable(),
    slug: "acme",
    role: "Software Engineer",
    company: "Acme",
    location: "Lisbon",
    startMonth: "2024-03",
    endMonth: "2025-06",
    summary: "Built the booking flow.",
    ...overrides,
  };
}

const roleWithoutSlug = { ...role(), slug: undefined };
const create = (overrides: Partial<ExperienceEditable> = {}) =>
  service.createExperienceDraft({ ...roleWithoutSlug, ...overrides });

describe.skipIf(Boolean(notReady))("experience data and service", { timeout: 60_000 }, () => {
  const db = getDb();

  beforeEach(async () => {
    await resetTestDb();
    revalidatedTags.length = 0;
    cacheTags.length = 0;
    cacheLives.length = 0;
  });

  afterAll(async () => {
    await (db.$client as Pool).end().catch(() => {});
  });

  it("[EXP-001] the tables hold one role per row, unique slugs, redirects that cascade and a single order row", async () => {
    const created = await create();
    const [row] = await db.select().from(experience).where(eq(experience.id, created.id));
    expect(row).toMatchObject({
      slug: "acme",
      status: "draft",
      role: "Software Engineer",
      skills: [],
      gallery: [],
      draft: null,
      version: 1,
      publishedAt: null,
    });
    expect(row!.id).toMatch(/^[0-9a-f-]{36}$/);
    await expect(
      db.insert(experience).values({ slug: "acme", details: emptyExperienceEditable().details }),
    ).rejects.toThrow();
    await expect(
      db.execute(sql`insert into experience (slug, status, details) values ('x', 'live', '{}'::jsonb)`),
    ).rejects.toThrow();
    await db.insert(experienceSlugRedirect).values({ oldSlug: "old", experienceId: created.id });
    await db.delete(experience).where(eq(experience.id, created.id));
    expect(await db.select().from(experienceSlugRedirect)).toEqual([]);
    await expect(db.execute(sql`insert into experience_order (id, version) values (2, 1)`)).rejects.toThrow();
  });

  it("[EXP-002] public reads are tagged experience, live daily, and return only published rows in order", async () => {
    expect(await service.getPublishedExperience()).toEqual([]);
    expect(await service.getPublishedExperienceBySlug("acme")).toBeNull();
    expect(cacheTags.flat()).toContain("experience");
    expect(cacheLives).toContain("days");

    const a = await create({ company: "Acme" });
    const b = await create({ company: "Beta", startMonth: "2025-01", endMonth: "2025-12" });
    await service.publishExperience(a.id, role({ slug: a.editing.slug }), a.version);
    // b stays a draft: never public.
    const list = await service.getPublishedExperience();
    expect(list.map((r) => r.slug)).toEqual(["acme"]);
    expect(await service.getPublishedExperienceBySlug(b.editing.slug)).toBeNull();
    // Draft values of a published row never leak.
    const published = (await service.readAdminExperience(a.id))!;
    await service.saveExperienceDraft(a.id, role({ slug: "acme", role: "Secret draft title" }), published.version);
    const after = await service.getPublishedExperienceBySlug("acme");
    expect(after && "role" in after ? after.role : null).toBe("Software Engineer");
    expect(JSON.stringify(await service.getPublishedExperience())).not.toContain("Secret draft title");
  });

  it("[EXP-002] the default seed creates no roles; the three sample roles come only from the sample seed", async () => {
    await seed(db);
    expect(await db.select().from(experience)).toEqual([]);
    expect(await service.getPublishedExperience()).toEqual([]);
    await seedSample(db);
    expect(SAMPLE_EXPERIENCE).toHaveLength(3);
    const rows = await db.select().from(experience);
    expect(rows).toHaveLength(3);
    expect(rows.every((r) => r.status === "published" && r.gallery.length > 0)).toBe(true);
    // Idempotent.
    await seedSample(db);
    expect(await db.select().from(experience)).toHaveLength(3);
  });

  it("[EXP-002] public reads return an empty list or null when the tables are missing", async () => {
    const { readPublishedExperience, readPublishedExperienceBySlug } = await import("../server/queries");
    const missing = {
      select: () => {
        throw Object.assign(new Error('relation "experience" does not exist'), { code: "42P01" });
      },
    } as unknown as typeof db;
    expect(await readPublishedExperience(missing)).toEqual([]);
    expect(await readPublishedExperienceBySlug(missing, "acme")).toBeNull();
  });

  it("[EXP-003] a draft save writes only the draft, bumps the version and revalidates nothing", async () => {
    const created = await create();
    revalidatedTags.length = 0;
    const saved = await service.saveExperienceDraft(created.id, role({ role: "Staff Engineer" }), created.version);
    expect(saved.version).toBe(created.version + 1);
    expect(saved.hasDraft).toBe(true);
    expect(saved.editing.role).toBe("Staff Engineer");
    const [row] = await db.select().from(experience).where(eq(experience.id, created.id));
    expect(row!.role).toBe("Software Engineer");
    expect(row!.draft?.role).toBe("Staff Engineer");
    expect(row!.draftUpdatedAt).toBeInstanceOf(Date);
    expect(revalidatedTags).toEqual([]);
  });

  it("[EXP-003] a stale version is a conflict and writes nothing", async () => {
    const created = await create();
    await service.saveExperienceDraft(created.id, role({ role: "First" }), created.version);
    await expect(
      service.saveExperienceDraft(created.id, role({ role: "Second" }), created.version),
    ).rejects.toBeInstanceOf(VersionConflictError);
    expect((await service.readAdminExperience(created.id))!.editing.role).toBe("First");
    await expect(
      service.saveExperienceDraft("00000000-0000-4000-8000-000000000000", role(), 1),
    ).rejects.toBeInstanceOf(ExperienceNotFoundError);
  });

  it("[EXP-003] creating a role inserts a draft placed by start date with a unique slug", async () => {
    const old = await create({ company: "Acme", startMonth: "2019-01", endMonth: "2020-01" });
    const newest = await create({ company: "Acme", startMonth: "2024-01", endMonth: "2024-06" });
    const middle = await create({ company: "Acme", startMonth: "2021-05", endMonth: "2022-01" });
    expect([old.editing.slug, newest.editing.slug, middle.editing.slug]).toEqual(["acme", "acme-2", "acme-3"]);
    expect([old.status, newest.status, middle.status]).toEqual(["draft", "draft", "draft"]);
    const list = await service.readAdminExperienceList();
    expect(list.items.map((i) => i.id)).toEqual([newest.id, middle.id, old.id]);
    expect(revalidatedTags).toEqual([]);
    // An explicit slug that is taken is refused.
    await expect(service.createExperienceDraft({ ...roleWithoutSlug, slug: "acme" })).rejects.toBeInstanceOf(
      SlugTakenError,
    );
  });

  it("[EXP-004] publishing copies the payload, clears the draft, revalidates and is visible on the next read", async () => {
    const created = await create();
    const drafted = await service.saveExperienceDraft(created.id, role({ role: "Draft role" }), created.version);
    revalidatedTags.length = 0;
    const published = await service.publishExperience(
      created.id,
      role({ role: "Principal Engineer", skills: ["React"] }),
      drafted.version,
    );
    expect(published).toMatchObject({ status: "published", hasDraft: false, version: drafted.version + 1 });
    expect(published.publishedAt).toBeInstanceOf(Date);
    expect(revalidatedTags).toEqual(["experience", "profile"]);
    const [read] = await service.getPublishedExperience();
    expect(read).toMatchObject({ role: "Principal Engineer", skills: ["React"], slug: "acme" });
    const [row] = await db.select().from(experience).where(eq(experience.id, created.id));
    expect(row!.draft).toBeNull();
  });

  it("[EXP-004] publishing refuses a role that fails the blocking checks", async () => {
    const created = await service.createExperienceDraft({ ...emptyExperienceEditable(), slug: "empty" });
    const { ExperienceValidationError } = await import("../server/errors");
    const error = await service
      .publishExperience(created.id, { ...emptyExperienceEditable(), slug: "empty" }, created.version)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ExperienceValidationError);
    expect((error as InstanceType<typeof ExperienceValidationError>).issues.map((i) => i.path[0]).sort()).toEqual([
      "company",
      "endMonth",
      "role",
      "startMonth",
      "summary",
    ]);
    expect(revalidatedTags).toEqual([]);
    expect(await service.getPublishedExperience()).toEqual([]);
  });

  it("[EXP-004] a stale publish is a conflict and changes nothing public", async () => {
    const created = await create();
    await service.saveExperienceDraft(created.id, role(), created.version);
    await expect(service.publishExperience(created.id, role(), created.version)).rejects.toBeInstanceOf(
      VersionConflictError,
    );
    expect(revalidatedTags).toEqual([]);
    expect(await service.getPublishedExperience()).toEqual([]);
  });

  it("[EXP-005] discard clears the draft with a version check", async () => {
    const created = await create();
    const pub = await service.publishExperience(created.id, role(), created.version);
    const drafted = await service.saveExperienceDraft(created.id, role({ role: "Changed" }), pub.version);
    await expect(service.discardExperienceDraft(created.id, pub.version)).rejects.toBeInstanceOf(
      VersionConflictError,
    );
    const discarded = await service.discardExperienceDraft(created.id, drafted.version);
    expect(discarded.hasDraft).toBe(false);
    expect(discarded.editing.role).toBe("Software Engineer");
  });

  it("[EXP-005] move to drafts unpublishes keeping the content and revalidates", async () => {
    const created = await create();
    const pub = await service.publishExperience(created.id, role(), created.version);
    revalidatedTags.length = 0;
    const moved = await service.unpublishExperience(created.id, pub.version);
    expect(moved.status).toBe("draft");
    expect(moved.editing.role).toBe("Software Engineer");
    expect(revalidatedTags).toEqual(["experience", "profile"]);
    expect(await service.getPublishedExperience()).toEqual([]);
    await expect(service.unpublishExperience(created.id, pub.version)).rejects.toBeInstanceOf(
      VersionConflictError,
    );
  });

  it("[EXP-005] duplicate creates a draft copy below the original with a new slug and the same media keys", async () => {
    const logo = key("-w256");
    const first = await create({ company: "Acme", startMonth: "2024-01", logoKey: logo });
    const second = await create({ company: "Beta", startMonth: "2020-01" });
    const pub = await service.publishExperience(first.id, role({ slug: "acme", logoKey: logo }), first.version);
    const copy = await service.duplicateExperience(first.id);
    expect(copy.status).toBe("draft");
    expect(copy.editing.slug).toBe("acme-2");
    expect(copy.editing.logoKey).toBe(logo);
    expect(copy.editing.role).toBe(pub.editing.role);
    const list = await service.readAdminExperienceList();
    expect(list.items.map((i) => i.id)).toEqual([first.id, copy.id, second.id]);
    await expect(service.duplicateExperience("00000000-0000-4000-8000-000000000000")).rejects.toBeInstanceOf(
      ExperienceNotFoundError,
    );
  });

  it("[EXP-005] delete removes the row and its objects except keys another role, the profile or settings use", async () => {
    const storage = createFakeStorage();
    const own = key("-w1600");
    const sharedWithRole = key("-w256");
    const usedByProfile = key("-w512");
    const usedBySettings = key("-w128");
    const inDetails = key("-w960");
    for (const k of [own, sharedWithRole, usedByProfile, usedBySettings, inDetails]) {
      await storage.put(k, new Uint8Array([1]), "image/webp");
    }
    const details = {
      type: "doc" as const,
      content: [
        { type: "image" as const, attrs: { src: inDetails, alt: "x", width: 10, height: 10, decorative: false } },
      ],
    };
    const gallery = [{ id: "p1", key: own, variants: [], width: 10, height: 10, caption: "" }];
    const target = await create({
      gallery,
      logoKey: sharedWithRole,
      ogImageKey: usedByProfile,
      metaTitle: "t",
      details,
    });
    const targetDraft = await service.saveExperienceDraft(
      target.id,
      role({ slug: target.editing.slug, logoKey: usedBySettings, gallery, details }),
      target.version,
    );
    await create({ company: "Other", logoKey: sharedWithRole });
    await seed(db);
    await db.insert(profile).values({
      id: 1,
      fullName: SAMPLE_PROFILE.fullName,
      coverBgConfig: SAMPLE_PROFILE.coverBgConfig,
      avatarKey: usedByProfile,
    });
    await db.update(siteSettings).set({ ogImageKey: usedBySettings });
    expect(await isExperienceUploadKeyReferenced(db, usedBySettings)).toBe(true);
    expect(await isExperienceUploadKeyReferenced(db, usedByProfile)).toBe(true);
    expect(await isExperienceUploadKeyReferenced(db, sharedWithRole)).toBe(true);
    revalidatedTags.length = 0;
    await service.deleteExperience(target.id, targetDraft.version, { storage });
    expect(await service.readAdminExperience(target.id)).toBeNull();
    expect(revalidatedTags).toEqual(["experience", "profile"]);
    expect(await storage.get(own)).toBeNull();
    expect(await storage.get(inDetails)).toBeNull();
    expect(await storage.get(sharedWithRole)).not.toBeNull();
    expect(await storage.get(usedByProfile)).not.toBeNull();
    expect(await storage.get(usedBySettings)).not.toBeNull();
  });

  it("[EXP-005] delete is version checked and keeps every object when the reference lookup fails", async () => {
    const storage = createFakeStorage();
    const own = key("-w1600");
    await storage.put(own, new Uint8Array([1]), "image/webp");
    const created = await create({ logoKey: own });
    await expect(service.deleteExperience(created.id, created.version + 5, { storage })).rejects.toBeInstanceOf(
      VersionConflictError,
    );
    expect(await service.readAdminExperience(created.id)).not.toBeNull();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await service.deleteExperience(created.id, created.version, {
      storage,
      isReferenced: async () => {
        throw new Error("db down");
      },
    });
    log.mockRestore();
    expect(await service.readAdminExperience(created.id)).toBeNull();
    expect(await storage.get(own)).not.toBeNull();
  });

  it("[EXP-091] publishing without a photo, logo or details image deletes its objects unless something still uses them", async () => {
    const storage = createFakeStorage();
    const photo = key("-w1600");
    const photoVariant = key("-w480");
    const inDetails = key("-w960");
    const sharedLogo = key("-w256");
    const usedByProfile = key("-w512");
    for (const k of [photo, photoVariant, inDetails, sharedLogo, usedByProfile]) {
      await storage.put(k, new Uint8Array([1]), "image/webp");
    }
    const details = {
      type: "doc" as const,
      content: [
        { type: "image" as const, attrs: { src: inDetails, alt: "x", width: 10, height: 10, decorative: false } },
      ],
    };
    const gallery = [
      { id: "p1", key: photo, variants: [{ key: photoVariant, width: 480, height: 300 }], width: 10, height: 10, caption: "" },
    ];
    const target = await create({ gallery, logoKey: sharedLogo, ogImageKey: usedByProfile, details });
    const first = await service.publishExperience(
      target.id,
      role({ slug: target.editing.slug, gallery, logoKey: sharedLogo, ogImageKey: usedByProfile, details }),
      target.version,
      { storage },
    );
    await create({ company: "Other", logoKey: sharedLogo });
    await seed(db);
    await db.insert(profile).values({
      id: 1,
      fullName: SAMPLE_PROFILE.fullName,
      coverBgConfig: SAMPLE_PROFILE.coverBgConfig,
      avatarKey: usedByProfile,
    });
    await service.publishExperience(
      target.id,
      role({ slug: target.editing.slug, gallery: [], logoKey: null, ogImageKey: null }),
      first.version,
      { storage },
    );
    expect(await storage.get(photo)).toBeNull();
    expect(await storage.get(photoVariant)).toBeNull();
    expect(await storage.get(inDetails)).toBeNull();
    expect(await storage.get(sharedLogo)).not.toBeNull();
    expect(await storage.get(usedByProfile)).not.toBeNull();
  });

  it("[EXP-091] a draft save never deletes a key the published copy still uses; a dropped draft-only key is deleted", async () => {
    const storage = createFakeStorage();
    const live = key("-w1600");
    const draftOnly = key("-w1600");
    for (const k of [live, draftOnly]) await storage.put(k, new Uint8Array([1]), "image/webp");
    const photo = (k: string, id: string) => ({ id, key: k, variants: [], width: 10, height: 10, caption: "" });
    const target = await create({ gallery: [photo(live, "p1")] });
    const published = await service.publishExperience(
      target.id,
      role({ slug: target.editing.slug, gallery: [photo(live, "p1")] }),
      target.version,
      { storage },
    );
    const withDraftPhoto = await service.saveExperienceDraft(
      target.id,
      role({ slug: target.editing.slug, gallery: [photo(live, "p1"), photo(draftOnly, "p2")] }),
      published.version,
      { storage },
    );
    // The draft drops both photos: the live one stays (still published), the draft-only one goes.
    await service.saveExperienceDraft(
      target.id,
      role({ slug: target.editing.slug, gallery: [] }),
      withDraftPhoto.version,
      { storage },
    );
    expect(await storage.get(live)).not.toBeNull();
    expect(await storage.get(draftOnly)).toBeNull();
  });

  it("[EXP-091] discarding a draft deletes its draft-only objects and keeps the published ones", async () => {
    const storage = createFakeStorage();
    const live = key("-w1600");
    const draftOnly = key("-w1600");
    for (const k of [live, draftOnly]) await storage.put(k, new Uint8Array([1]), "image/webp");
    const target = await create({ logoKey: live });
    const published = await service.publishExperience(
      target.id,
      role({ slug: target.editing.slug, logoKey: live }),
      target.version,
      { storage },
    );
    const drafted = await service.saveExperienceDraft(
      target.id,
      role({ slug: target.editing.slug, logoKey: draftOnly }),
      published.version,
      { storage },
    );
    expect(await storage.get(live)).not.toBeNull();
    await service.discardExperienceDraft(target.id, drafted.version, { storage });
    expect(await storage.get(draftOnly)).toBeNull();
    expect(await storage.get(live)).not.toBeNull();
  });

  it("[EXP-091] cleanup is best effort: a failing lookup or unavailable storage keeps the objects and the write succeeds", async () => {
    const storage = createFakeStorage();
    const own = key("-w1600");
    await storage.put(own, new Uint8Array([1]), "image/webp");
    const target = await create({ logoKey: own });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const saved = await service.saveExperienceDraft(
      target.id,
      role({ slug: target.editing.slug, logoKey: null }),
      target.version,
      {
        storage,
        isReferenced: async () => {
          throw new Error("db down");
        },
      },
    );
    expect(saved.editing.logoKey).toBeNull();
    // The draft no longer stores it, but the role's own columns (never published) still do.
    expect(await storage.get(own)).not.toBeNull();
    const published = await service.publishExperience(
      target.id,
      role({ slug: target.editing.slug, logoKey: null }),
      saved.version,
      {
        getStorage: async () => {
          throw new Error("storage not configured");
        },
      },
    );
    log.mockRestore();
    expect(published.status).toBe("published");
    expect(await storage.get(own)).not.toBeNull();
  });

  it("[EXP-005] profile media processing never deletes a key that only a role stores", async () => {
    const storage = createFakeStorage();
    const logo = key("-w256");
    await storage.put(logo, new TextEncoder().encode("not an image"), "image/png");
    await create({ logoKey: logo });
    const error = await processUploadedProfileMedia(
      storage,
      { key: logo, kind: "avatar" },
      { isReferenced: (k) => isUploadKeyReferenced(db, k) },
    ).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect(await storage.get(logo)).not.toBeNull();
    // Once no role stores it, the same failure deletes it.
    await db.delete(experience);
    await processUploadedProfileMedia(
      storage,
      { key: logo, kind: "avatar" },
      { isReferenced: (k) => isUploadKeyReferenced(db, k) },
    ).catch(() => {});
    expect(await storage.get(logo)).toBeNull();
  });

  it("[EXP-007] a published slug change stores a redirect and the old slug resolves to the new one", async () => {
    const created = await create();
    const v1 = await service.publishExperience(created.id, role({ slug: "acme" }), created.version);
    const v2 = await service.publishExperience(created.id, role({ slug: "acme-labs" }), v1.version);
    await service.publishExperience(created.id, role({ slug: "acme-global" }), v2.version);
    expect(await service.getPublishedExperienceBySlug("acme")).toEqual({ redirectTo: "acme-global" });
    expect(await service.getPublishedExperienceBySlug("acme-labs")).toEqual({ redirectTo: "acme-global" });
    const current = await service.getPublishedExperienceBySlug("acme-global");
    expect(current && "slug" in current ? current.slug : null).toBe("acme-global");
    expect(await service.getPublishedExperienceBySlug("nope")).toBeNull();
    // A slug change of a never-published draft stores no redirect.
    const draft = await create({ company: "Draft Co" });
    await service.publishExperience(draft.id, role({ slug: "draft-co-renamed" }), draft.version);
    expect(await service.getPublishedExperienceBySlug("draft-co")).toBeNull();
  });

  it("[EXP-007] publishing a slug another role uses is refused", async () => {
    const a = await create({ company: "Acme" });
    const b = await create({ company: "Beta" });
    await service.publishExperience(a.id, role({ slug: "acme" }), a.version);
    await expect(service.publishExperience(b.id, role({ slug: "acme" }), b.version)).rejects.toBeInstanceOf(
      SlugTakenError,
    );
  });

  it("[EXP-008] reorder rewrites positions, bumps the order version and revalidates", async () => {
    const a = await create({ company: "A", startMonth: "2024-01" });
    const b = await create({ company: "B", startMonth: "2023-01" });
    const c = await create({ company: "C", startMonth: "2022-01" });
    const before = await service.readAdminExperienceList();
    expect(before.items.map((i) => i.id)).toEqual([a.id, b.id, c.id]);
    revalidatedTags.length = 0;
    const result = await service.reorderExperience([c.id, a.id, b.id], before.orderVersion);
    expect(result.orderVersion).toBe(before.orderVersion + 1);
    expect(revalidatedTags).toEqual(["experience", "profile"]);
    const after = await service.readAdminExperienceList();
    expect(after.items.map((i) => i.id)).toEqual([c.id, a.id, b.id]);
    const [order] = await db.select().from(experienceOrder);
    expect(order!.version).toBe(after.orderVersion);
  });

  it("[EXP-080] reorder, a timeline-ordered create and duplicate leave the other roles' updatedAt (the Saved time) as it was", async () => {
    const stamps = async () =>
      new Map(
        (await db.select({ id: experience.id, at: experience.updatedAt }).from(experience)).map(
          (r) => [r.id, r.at.getTime()],
        ),
      );
    const a = await create({ company: "A", startMonth: "2024-01" });
    const b = await create({ company: "B", startMonth: "2023-01" });
    const c = await create({ company: "C", startMonth: "2022-01" });
    const before = await stamps();
    const list = await service.readAdminExperienceList();
    await service.reorderExperience([c.id, a.id, b.id], list.orderVersion);
    expect(await stamps()).toEqual(before);
    // Created between A and B in the timeline: B and C move down a place.
    const d = await create({ company: "D", startMonth: "2023-06" });
    const copy = await service.duplicateExperience(a.id);
    const after = await stamps();
    after.delete(d.id);
    after.delete(copy.id);
    expect(after).toEqual(before);
  });

  it("[EXP-008] a stale order version or a mismatched id set is a conflict and changes nothing", async () => {
    const a = await create({ company: "A", startMonth: "2024-01" });
    const b = await create({ company: "B", startMonth: "2023-01" });
    const { orderVersion } = await service.readAdminExperienceList();
    revalidatedTags.length = 0;
    for (const [ids, version] of [
      [[b.id, a.id], orderVersion - 1],
      [[b.id], orderVersion],
      [[b.id, a.id, "00000000-0000-4000-8000-000000000000"], orderVersion],
    ] as const) {
      await expect(service.reorderExperience([...ids], version)).rejects.toBeInstanceOf(VersionConflictError);
    }
    const after = await service.readAdminExperienceList();
    expect(after.items.map((i) => i.id)).toEqual([a.id, b.id]);
    expect(after.orderVersion).toBe(orderVersion);
    expect(revalidatedTags).toEqual([]);
  });
});
