import { eq } from "drizzle-orm";
import { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { testimonials } from "@/server/db/schema";
import { resetTestDb } from "@/server/db/test-helpers";
import { testDbNotReadyReason } from "@/server/db/test-ready";
import type { TestimonialInput } from "../schemas/testimonials";

vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: () => {},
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
    it("[TST-077] the test database is prepared in CI", () => {
      throw new Error(message);
    });
  } else {
    console.warn(`[skipped] ${message}`);
  }
}

const { getDb } = await import("@/server/db/client");
await import("../index");
const service = await import("../server/service");
const { testimonialsOverviewSource } = await import("../server/overview");

describe.skipIf(Boolean(notReady))(
  "testimonials Overview on real rows",
  { timeout: 60_000 },
  () => {
    const db = getDb();

    beforeEach(async () => {
      await resetTestDb();
    });

    afterAll(async () => {
      await (db.$client as Pool).end().catch(() => {});
    });

    function input(overrides: Partial<TestimonialInput> = {}): TestimonialInput {
      return {
        quote: "Reliable, clear in code review, and quick to pick up new tools.",
        authorName: "Pablo Ortiz",
        authorRole: "",
        company: "",
        initials: "",
        avatarKey: null,
        visible: true,
        ...overrides,
      };
    }

    async function create(overrides: Partial<TestimonialInput> = {}) {
      const result = await service.createTestimonial(input(overrides));
      if (!result.ok) throw new Error("create failed");
      return result.testimonial;
    }

    const source = () =>
      testimonialsOverviewSource({ now: () => new Date("2026-12-07T12:00:00Z") });
    const check = async () => (await source().checklist!())[0]!;

    it("[TST-077] the '2+ testimonials' check flips at two visible; stats count hidden ones as drafts", async () => {
      expect(await check()).toMatchObject({ label: "2+ testimonials", done: false });
      const a = await create({ authorName: "Hana Sato" });
      await create({ authorName: "Hidden Person", visible: false });
      expect(await check()).toMatchObject({ done: false });
      expect(await source().stats!()).toEqual({ publishedItems: 1, drafts: 1 });
      const b = await create({ authorName: "Priya Desai" });
      expect(await check()).toMatchObject({ done: true, href: "/admin/testimonials" });
      expect(await source().stats!()).toEqual({ publishedItems: 2, drafts: 1 });
      // Hiding one of the two drops the check again.
      const hidden = await service.saveTestimonial(
        b.id,
        input({ authorName: "Priya Desai", visible: false }),
        b.version,
      );
      expect(hidden.ok).toBe(true);
      expect(await check()).toMatchObject({ done: false });
      expect(a.visible).toBe(true);
    });

    it("[TST-077] activity comes from real rows; a reorder, a create shift and a delete compaction add no 'You saved'", async () => {
      const a = await create({ authorName: "Hana Sato" });
      const b = await create({ authorName: "Priya Desai" });
      const c = await create({ authorName: "Hidden Person", visible: false });
      // Make the stamps distinct and ordered: A oldest, then B, then C.
      const base = Date.parse("2026-12-01T12:00:00Z");
      for (const [i, id] of [a.id, b.id, c.id].entries()) {
        await db
          .update(testimonials)
          .set({ updatedAt: new Date(base + i * 60_000) })
          .where(eq(testimonials.id, id));
      }
      const subjects = async () => (await source().activity!()).map((r) => r.subject);
      expect(await subjects()).toEqual([
        "Hidden Person's testimonial",
        "Priya Desai's testimonial",
        "Hana Sato's testimonial",
      ]);

      // A reorder moves every position and saves nobody.
      const state = await service.readAdminTestimonials();
      const reordered = await service.reorderTestimonials([a.id, b.id, c.id], state.orderVersion);
      expect(reordered.ok).toBe(true);
      expect(await subjects()).toEqual([
        "Hidden Person's testimonial",
        "Priya Desai's testimonial",
        "Hana Sato's testimonial",
      ]);

      // A create shifts the others down; only the new one is saved now.
      await create({ authorName: "Pablo Ortiz" });
      expect((await subjects()).slice(1)).toEqual([
        "Hidden Person's testimonial",
        "Priya Desai's testimonial",
        "Hana Sato's testimonial",
      ]);

      // A delete compacts the positions after it; nobody else moves up the activity.
      const now = await service.readAdminTestimonials();
      const pablo = now.items.find((i) => i.authorName === "Pablo Ortiz")!;
      expect((await service.deleteTestimonial(pablo.id, pablo.version)).ok).toBe(true);
      expect(await subjects()).toEqual([
        "Hidden Person's testimonial",
        "Priya Desai's testimonial",
        "Hana Sato's testimonial",
      ]);

      // A save moves its testimonial to the top of the activity.
      const saved = await service.saveTestimonial(
        a.id,
        input({ authorName: "Hana Sato", company: "Halcyon" }),
        a.version,
      );
      expect(saved.ok).toBe(true);
      expect((await subjects())[0]).toBe("Hana Sato's testimonial");
    });
  },
);
