import { eq } from "drizzle-orm";
import { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createDb } from "@/server/db/client";
import { project, projectSlugRedirect } from "@/server/db/schema";
import { SAMPLE_PROJECTS } from "@/server/db/seed-sample";
import { resetTestDb } from "@/server/db/test-helpers";
import { testDbNotReadyReason } from "@/server/db/test-ready";
import { readProjectRouteStatus } from "../server/route-status";

const testUrl = process.env.TEST_DATABASE_URL;

async function notReadyReason(): Promise<string | undefined> {
  const base = await testDbNotReadyReason(testUrl);
  if (base) return base;
  const probe = new Pool({ connectionString: testUrl, max: 1, connectionTimeoutMillis: 5000 });
  try {
    await probe.query("select 1 from project limit 1");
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
    it("[PRJ-070] the test database is prepared in CI", () => {
      throw new Error(message);
    });
  } else {
    console.warn(`[skipped] ${message}`);
  }
}
const conn = notReady ? null : createDb(testUrl!);

async function insertProject(slug: string, over: Partial<typeof project.$inferInsert> = {}) {
  const [row] = await conn!.db
    .insert(project)
    .values({
      ...structuredClone(SAMPLE_PROJECTS[0]!),
      slug,
      detailsText: "",
      status: "published",
      position: 0,
      publishedAt: new Date(),
      ...over,
    })
    .returning({ id: project.id });
  return row!.id;
}

describe.skipIf(Boolean(notReady))(
  "projects route status read (proxy)",
  { timeout: 60_000 },
  () => {
    beforeEach(async () => {
      await resetTestDb();
    });
    afterAll(async () => {
      await conn?.pool.end();
    });

    it("[PRJ-070] reads the database directly: a change is seen at once, with no cache to revalidate", async () => {
      const db = conn!.db;
      expect(await readProjectRouteStatus(db, { list: true })).toEqual({ kind: "missing" });
      const id = await insertProject("skyvoya");
      expect(await readProjectRouteStatus(db, { list: true })).toEqual({ kind: "pass" });
      expect(await readProjectRouteStatus(db, { slug: "skyvoya" })).toEqual({ kind: "pass" });

      await db.update(project).set({ showCaseStudy: false }).where(eq(project.id, id));
      expect(await readProjectRouteStatus(db, { slug: "skyvoya" })).toEqual({ kind: "missing" });
      // Case study off: the list still shows the card.
      expect(await readProjectRouteStatus(db, { list: true })).toEqual({ kind: "pass" });
      await db.update(project).set({ showOnHomepage: false }).where(eq(project.id, id));
      expect(await readProjectRouteStatus(db, { list: true })).toEqual({ kind: "missing" });
      await db
        .update(project)
        .set({ status: "draft", showCaseStudy: true, showOnHomepage: true })
        .where(eq(project.id, id));
      expect(await readProjectRouteStatus(db, { slug: "skyvoya" })).toEqual({ kind: "missing" });
      expect(await readProjectRouteStatus(db, { list: true })).toEqual({ kind: "missing" });
    });

    it("[PRJ-069] a project hidden from the homepage keeps its case study page", async () => {
      const db = conn!.db;
      await insertProject("skyvoya", { showOnHomepage: false });
      expect(await readProjectRouteStatus(db, { slug: "skyvoya" })).toEqual({ kind: "pass" });
      expect(await readProjectRouteStatus(db, { list: true })).toEqual({ kind: "missing" });
    });

    it("[PRJ-008] an old slug redirects to the current one, or is missing when that project's case study is off", async () => {
      const db = conn!.db;
      const id = await insertProject("skyvoya-travel");
      await db.insert(projectSlugRedirect).values({ oldSlug: "skyvoya", projectId: id });
      expect(await readProjectRouteStatus(db, { slug: "skyvoya" })).toEqual({
        kind: "redirect",
        to: "skyvoya-travel",
      });
      await db.update(project).set({ showCaseStudy: false }).where(eq(project.id, id));
      expect(await readProjectRouteStatus(db, { slug: "skyvoya" })).toEqual({ kind: "missing" });
      await db
        .update(project)
        .set({ showCaseStudy: true, status: "draft" })
        .where(eq(project.id, id));
      expect(await readProjectRouteStatus(db, { slug: "skyvoya" })).toEqual({ kind: "missing" });
      expect(await readProjectRouteStatus(db, { slug: "never-was" })).toEqual({ kind: "missing" });
    });
  },
);
