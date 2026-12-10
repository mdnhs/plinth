import { cacheLife, cacheTag } from "next/cache";
import { cacheTags, commitAndRevalidate } from "@/server/cache";
import { getDb, type Db } from "@/server/db/client";
import { VersionConflictError } from "@/server/errors";
import {
  testimonialInputSchema,
  type AdminTestimonial,
  type AdminTestimonials,
  type PublicTestimonial,
  type TestimonialInput,
} from "../schemas/testimonials";
import {
  notFound,
  orderMismatch,
  versionConflict,
  type OrderMismatch,
  type TestimonialFailure,
  type ValidationFailed,
  type VersionConflict,
} from "./errors";
import { readTestimonialKeys } from "./key-references";
import { cleanupTestimonialMedia, type TestimonialMediaDeps } from "./media";
import {
  OrderMismatchError,
  TestimonialMissingError,
  insertTestimonial,
  readAdminTestimonial as readAdminTestimonialRow,
  readAdminTestimonials as readAdminTestimonialRows,
  readVisibleTestimonials,
  readWriteState,
  removeTestimonial,
  writeTestimonial,
  writeTestimonialsOrder,
} from "./queries";

export type TestimonialServiceDeps = { db?: Db };

/** Storage for removing objects a write leaves unreferenced (TST-013). */
export type TestimonialWriteDeps = TestimonialServiceDeps & TestimonialMediaDeps;

const db = (deps: TestimonialServiceDeps) => deps.db ?? getDb();

/** The one tag public testimonial reads carry (TST-002); writes that can change the site revalidate it. */
const PUBLIC_TAGS = [cacheTags.testimonials];

/** Revalidates `testimonials` after `work` committed (read-your-writes before the answer, TST-003..TST-005, TST-007). */
const commitPublic = <T>(work: () => Promise<T>) => commitAndRevalidate(PUBLIC_TAGS, work);

/** Validates with the input schema, or answers `validation_failed` with field paths (TST-006). */
function parse(value: unknown): { ok: true; input: TestimonialInput } | ValidationFailed {
  const result = testimonialInputSchema.safeParse(value);
  if (result.success) return { ok: true, input: result.data };
  return {
    ok: false,
    code: "validation_failed",
    issues: result.error.issues.map((issue) => ({
      path: issue.path.map((p) => (typeof p === "number" ? p : String(p))),
      message: issue.message,
    })),
  };
}

/** Maps the write errors of the queries to a failure result; anything else is rethrown. */
function failureOf(error: unknown): TestimonialFailure {
  if (error instanceof TestimonialMissingError) return notFound;
  if (error instanceof VersionConflictError) return versionConflict;
  throw error;
}

/**
 * Removes the objects a testimonial held before a write and no longer holds (TST-013). Runs after the commit and the
 * revalidation; never fails the write.
 */
async function cleanup(
  before: Set<string>,
  after: () => Promise<Set<string>>,
  deps: TestimonialWriteDeps,
  label: string,
): Promise<void> {
  if (before.size === 0) return;
  try {
    await cleanupTestimonialMedia(before, await after(), { ...deps, db: db(deps) }, label);
  } catch (error) {
    console.error(`testimonials ${label}: media cleanup skipped`, error);
  }
}

/**
 * The visible testimonials in `position` order (TST-002, TST-008), cached and tagged `testimonials` (and
 * `site-settings`, whose public media URL the photo URLs use). An empty list when there are none or the table is
 * missing.
 */
export async function getVisibleTestimonials(): Promise<PublicTestimonial[]> {
  "use cache";
  cacheTag(cacheTags.testimonials, cacheTags.siteSettings);
  cacheLife("max");
  return readVisibleTestimonials(getDb());
}

/** Uncached admin list (TST-030): every testimonial in order with the order version and the storage state. */
export async function readAdminTestimonials(
  deps: TestimonialServiceDeps = {},
): Promise<AdminTestimonials> {
  return readAdminTestimonialRows(db(deps));
}

/** Uncached admin state of one testimonial, or null when the id is unknown. */
export async function readAdminTestimonial(
  id: string,
  deps: TestimonialServiceDeps = {},
): Promise<AdminTestimonial | null> {
  return readAdminTestimonialRow(db(deps), id);
}

/**
 * Creates a testimonial at the top of the order with version 1 and bumps the order version (TST-003). A visible one
 * revalidates `testimonials` before the answer; a hidden one changes nothing public.
 */
export async function createTestimonial(
  value: unknown,
  deps: TestimonialServiceDeps = {},
): Promise<{ ok: true; testimonial: AdminTestimonial; orderVersion: number } | ValidationFailed> {
  const parsed = parse(value);
  if (!parsed.ok) return parsed;
  const database = db(deps);
  const insert = () => insertTestimonial(database, parsed.input);
  const { id, orderVersion } = parsed.input.visible ? await commitPublic(insert) : await insert();
  const testimonial = await readAdminTestimonialRow(database, id);
  if (!testimonial) throw new Error("created testimonial not found");
  return { ok: true, testimonial, orderVersion };
}

/**
 * Saves a testimonial (TST-004): Save publishes (OD-225). The version must be current (`version_conflict`
 * otherwise, nothing written). Revalidates `testimonials` before the answer when the row is or was visible; a hidden
 * row that stays hidden revalidates nothing. A replaced or removed photo is then cleaned up (TST-013).
 */
export async function saveTestimonial(
  id: string,
  value: unknown,
  version: number,
  deps: TestimonialWriteDeps = {},
): Promise<{ ok: true; testimonial: AdminTestimonial } | TestimonialFailure> {
  const parsed = parse(value);
  if (!parsed.ok) return parsed;
  const database = db(deps);
  const before = await readWriteState(database, id);
  if (!before) return notFound;
  if (before.version !== version) return versionConflict;
  // The write is version checked, so the state read above is the state it replaces.
  const write = () => writeTestimonial(database, id, parsed.input, version);
  try {
    if (before.visible || parsed.input.visible) await commitPublic(write);
    else await write();
  } catch (error) {
    return failureOf(error);
  }
  await cleanup(before.keys, () => readTestimonialKeys(database, id), deps, "save");
  const testimonial = await readAdminTestimonialRow(database, id);
  if (!testimonial) return notFound;
  return { ok: true, testimonial };
}

/**
 * Deletes a testimonial (TST-005): version checked, positions compacted, the order version bumped; a visible one
 * revalidates `testimonials`. Its photo is then cleaned up except keys any feature still references (TST-013).
 * Answers the new order version, so the list's next reorder sends it (no 409 after a delete).
 */
export async function deleteTestimonial(
  id: string,
  version: number,
  deps: TestimonialWriteDeps = {},
): Promise<{ ok: true; orderVersion: number } | TestimonialFailure> {
  let removed: { visible: boolean; keys: Set<string>; orderVersion: number };
  try {
    removed = await removeTestimonial(db(deps), id, version);
  } catch (error) {
    return failureOf(error);
  }
  if (removed.visible) await commitPublic(async () => undefined);
  await cleanup(removed.keys, async () => new Set(), deps, "delete");
  return { ok: true, orderVersion: removed.orderVersion };
}

/**
 * Reorders every testimonial (TST-007): `version` must be the current order version (`version_conflict`) and `ids`
 * each testimonial exactly once (`order_mismatch`); otherwise nothing changes. Revalidates `testimonials`.
 */
export async function reorderTestimonials(
  ids: string[],
  version: number,
  deps: TestimonialServiceDeps = {},
): Promise<{ ok: true; orderVersion: number } | VersionConflict | OrderMismatch> {
  try {
    const orderVersion = await commitPublic(() => writeTestimonialsOrder(db(deps), ids, version));
    return { ok: true, orderVersion };
  } catch (error) {
    if (error instanceof VersionConflictError) return versionConflict;
    if (error instanceof OrderMismatchError) return orderMismatch;
    throw error;
  }
}
