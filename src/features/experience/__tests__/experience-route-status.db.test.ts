import { eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createDb } from "@/server/db/client";
import { withStatementTimeout } from "@/server/db/route-status";
import { experience, experienceSlugRedirect } from "@/server/db/schema";
import { SAMPLE_EXPERIENCE } from "@/server/db/seed-sample";
import { resetTestDb } from "@/server/db/test-helpers";
import { testDbNotReadyReason } from "@/server/db/test-ready";
import { readExperienceRouteStatus } from "../server/route-status";

const testUrl = process.env.TEST_DATABASE_URL;
const notReady = await testDbNotReadyReason(testUrl);
const conn = notReady ? null : createDb(testUrl!);

async function insertRole(slug: string, over: Partial<typeof experience.$inferInsert> = {}) {
  const [row] = await conn!.db
    .insert(experience)
    .values({
      ...structuredClone(SAMPLE_EXPERIENCE[0]!),
      slug,
      detailsText: "",
      status: "published",
      position: 0,
      publishedAt: new Date(),
      ...over,
    })
    .returning({ id: experience.id });
  return row!.id;
}

describe.skipIf(Boolean(notReady))("experience route status read (proxy)", () => {
  beforeEach(async () => {
    await resetTestDb();
  });
  afterAll(async () => {
    await conn?.pool.end();
  });

  it("[EXP-069] reads the database directly: a change is seen at once, with no cache to revalidate", async () => {
    const db = conn!.db;
    expect(await readExperienceRouteStatus(db, { list: true })).toEqual({ kind: "missing" });
    const id = await insertRole("kestrel-labs");
    expect(await readExperienceRouteStatus(db, { list: true })).toEqual({ kind: "pass" });
    expect(await readExperienceRouteStatus(db, { slug: "kestrel-labs" })).toEqual({ kind: "pass" });

    await db.update(experience).set({ showDetailsLink: false }).where(eq(experience.id, id));
    expect(await readExperienceRouteStatus(db, { slug: "kestrel-labs" })).toEqual({
      kind: "missing",
    });
    await db.update(experience).set({ showOnHomepage: false }).where(eq(experience.id, id));
    expect(await readExperienceRouteStatus(db, { list: true })).toEqual({ kind: "missing" });
    await db
      .update(experience)
      .set({ status: "draft", showDetailsLink: true })
      .where(eq(experience.id, id));
    expect(await readExperienceRouteStatus(db, { slug: "kestrel-labs" })).toEqual({
      kind: "missing",
    });
  });

  it("[EXP-007] an old slug redirects to the current one, or is missing when that role has no details page", async () => {
    const db = conn!.db;
    const id = await insertRole("kestrel-labs");
    await db.insert(experienceSlugRedirect).values({ oldSlug: "kestrel-old", experienceId: id });
    expect(await readExperienceRouteStatus(db, { slug: "kestrel-old" })).toEqual({
      kind: "redirect",
      to: "kestrel-labs",
    });
    await db.update(experience).set({ showDetailsLink: false }).where(eq(experience.id, id));
    expect(await readExperienceRouteStatus(db, { slug: "kestrel-old" })).toEqual({
      kind: "missing",
    });
    expect(await readExperienceRouteStatus(db, { slug: "never-was" })).toEqual({ kind: "missing" });
  });

  it("[EXP-069] the proxy read runs under a short statement timeout, so a slow query is cancelled by the server", async () => {
    const db = conn!.db;
    await expect(
      withStatementTimeout(db, 50, (tx) => tx.execute(sql`select pg_sleep(2)`)),
    ).rejects.toMatchObject({ cause: { code: "57014" } });
    // The setting is local to that transaction: the pool's next query runs without it.
    const rows = await db.execute(sql`select current_setting('statement_timeout') as t`);
    expect(rows.rows[0]).toEqual({ t: "0" });
    expect(await readExperienceRouteStatus(db, { list: true })).toEqual({ kind: "missing" });
  });
});
