import { eq } from "drizzle-orm";
import { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { technologies } from "@/server/db/schema";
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
    it("[TEC-077] the test database is prepared in CI", () => {
      throw new Error(message);
    });
  } else {
    console.warn(`[skipped] ${message}`);
  }
}

const { getDb } = await import("@/server/db/client");
await import("../index");
const service = await import("../server/service");
const { techStackOverviewSource } = await import("../server/overview");

describe.skipIf(Boolean(notReady))("tech stack Overview on real rows", { timeout: 60_000 }, () => {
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

  async function group(name: string) {
    const result = await service.createGroup({ name });
    if (!result.ok) throw new Error("group create failed");
    return result.group;
  }

  async function create(input: Partial<TechnologyInput> & { groupId: string }) {
    const result = await service.createTechnology({
      name: "Next.js",
      monogram: "",
      logoKey: null,
      visible: true,
      ...input,
    });
    if (!result.ok) throw new Error("create failed");
    return result.technology;
  }

  it("[TEC-077] stats, the missing-logo row and the activity come from real rows; a reorder or a move's compaction adds no 'You saved'", async () => {
    const frontend = await group("Frontend");
    const tools = await group("Tools");
    const a = await create({ groupId: frontend.id, name: "Next.js" });
    const b = await create({
      groupId: frontend.id,
      name: "React",
      logoKey: "uploads/2026/00000000-0000-4000-8000-0000000000e1-w256.webp",
    });
    const c = await create({ groupId: frontend.id, name: "Hidden", visible: false });
    await create({ groupId: tools.id, name: "Figma" });
    // Make the stamps distinct and ordered: A oldest, then B, C, Figma.
    const base = Date.parse("2026-12-01T12:00:00Z");
    for (const [i, id] of [a.id, b.id, c.id].entries()) {
      await db
        .update(technologies)
        .set({ updatedAt: new Date(base + i * 60_000) })
        .where(eq(technologies.id, id));
    }
    const source = () => techStackOverviewSource({ now: () => new Date("2026-12-07T12:00:00Z") });
    expect(await source().stats!()).toEqual({ publishedItems: 3, drafts: 1 });
    expect((await source().attention!()).map((r) => r.title)).toEqual([
      "2 technologies are missing a logo",
    ]);
    const subjects = async () => (await source().activity!()).map((r) => r.subject);
    expect(await subjects()).toEqual(["Figma", "Hidden", "React", "Next.js"]);

    // A reorder of the group and of the groups saves nobody.
    const state = await service.readAdminTechStack();
    const fv = state.groups.find((g) => g.id === frontend.id)!.version;
    expect((await service.reorderTechnologies(frontend.id, [c.id, b.id, a.id], fv)).ok).toBe(true);
    expect((await service.reorderGroups([tools.id, frontend.id], state.groupsVersion)).ok).toBe(
      true,
    );
    expect(await subjects()).toEqual(["Figma", "Hidden", "React", "Next.js"]);

    // A save moves its technology to the top; the move's compaction of the old group moves nobody else.
    const moved = await service.saveTechnology(
      a.id,
      { name: "Next.js", groupId: tools.id, monogram: "", logoKey: null, visible: true },
      a.version,
    );
    expect(moved.ok).toBe(true);
    expect(await subjects()).toEqual(["Next.js", "Figma", "Hidden", "React"]);

    // Giving the last visible technology a logo removes the attention row.
    const saved = await service.saveTechnology(
      a.id,
      {
        name: "Next.js",
        groupId: tools.id,
        monogram: "",
        logoKey: "uploads/2026/00000000-0000-4000-8000-0000000000e2-w256.webp",
        visible: true,
      },
      a.version + 1,
    );
    expect(saved.ok).toBe(true);
    expect((await source().attention!()).map((r) => r.title)).toEqual([
      "1 technology is missing a logo",
    ]);
  });
});
