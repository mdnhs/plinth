import { and, eq, sql } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { homepageLayout } from "@/server/db/schema";
import { HOMEPAGE_LAYOUT_DEFAULTS } from "@/server/db/seed";
import { VersionConflictError } from "@/server/errors";
import {
  sectionTypes,
  type HomepageLayout,
  type HomepageLayoutUpdate,
  type SectionConfig,
} from "../schemas/sections";

const ROW_ID = 1;

/** Known types once each in stored order; a missing type is appended visible, in the default order (SEC-004). */
function normalizeSections(raw: readonly SectionConfig[]): SectionConfig[] {
  const byType = new Map(raw.map((item) => [item.type, item]));
  const ordered: SectionConfig[] = [];
  for (const item of raw) {
    if (sectionTypes.includes(item.type) && !ordered.some((existing) => existing.type === item.type)) {
      ordered.push(item);
    }
  }
  for (const { type } of HOMEPAGE_LAYOUT_DEFAULTS) {
    if (!byType.has(type)) {
      ordered.push({ type, visible: true });
    }
  }
  return ordered;
}

/** Default layout returned when the database row is missing (`version: 0`, `SEC-003`). */
export function defaultHomepageLayout(): HomepageLayout {
  return {
    sections: HOMEPAGE_LAYOUT_DEFAULTS.map((item) => ({ ...item })),
    version: 0,
    updatedAt: null,
  };
}

/** Uncached read of the single `homepage_layout` row (`GET /api/admin/sections`). */
export async function readHomepageLayout(db: Db): Promise<HomepageLayout> {
  const [row] = await db.select().from(homepageLayout).where(eq(homepageLayout.id, ROW_ID));
  if (!row) return defaultHomepageLayout();
  return {
    sections: normalizeSections(row.sections),
    version: row.version,
    updatedAt: row.updatedAt,
  };
}

/**
 * Atomic optimistic-concurrency replace (`SEC-023`, `SEC-036`): inserts `version = 1` when `input.version === 0`,
 * or updates where `id = 1 AND version = input.version`, bumping `version` atomically. Throws
 * `VersionConflictError` when stale.
 */
export async function writeHomepageLayout(
  db: Db,
  input: HomepageLayoutUpdate,
): Promise<HomepageLayout> {
  const sections = input.sections.map((item) => ({ ...item }));
  const [row] =
    input.version === 0
      ? await db
          .insert(homepageLayout)
          .values({ id: ROW_ID, sections, version: 1 })
          .onConflictDoNothing()
          .returning()
      : await db
          .update(homepageLayout)
          .set({ sections, version: sql`${homepageLayout.version} + 1` })
          .where(and(eq(homepageLayout.id, ROW_ID), eq(homepageLayout.version, input.version)))
          .returning();
  if (!row) throw new VersionConflictError();
  return {
    sections: normalizeSections(row.sections),
    version: row.version,
    updatedAt: row.updatedAt,
  };
}

