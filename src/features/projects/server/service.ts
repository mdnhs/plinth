import { cacheLife, cacheTag, revalidatePath } from "next/cache";
import type { z } from "zod";
import { cacheTags, commitAndRevalidate, RevalidateFailedError } from "@/server/cache";
import { getDb, type Db } from "@/server/db/client";
import { VersionConflictError } from "@/server/errors";
import {
  projectCreateSchema,
  projectEditableSchema,
  projectPublishableSchema,
  type AdminProject,
  type AdminProjectList,
  type ProjectBulkAction,
  type ProjectCreateInput,
  type ProjectEditable,
  type PublicProject,
} from "../schemas/project";
import { ProjectNotFoundError, ProjectSlugTakenError, ProjectValidationError } from "./errors";
import { readProjectKeys } from "./key-references";
import { cleanupProjectMedia, type ProjectMediaDeps } from "./media";
import {
  clearProjectDraft,
  insertDuplicate,
  insertProject,
  readAdminProject as readAdminProjectRow,
  readAdminProjectList as readAdminProjectListRows,
  readPublishedProjectBySlug,
  readPublishedProjects,
  readStackSuggestions,
  removeProject,
  writeOrder,
  writeProjectDraft,
  writePublishedProject,
  writeUnpublished,
} from "./queries";

export type ProjectServiceDeps = { db?: Db };

/** Storage for removing objects a write leaves unreferenced (PRJ-013). */
export type ProjectWriteDeps = ProjectServiceDeps & ProjectMediaDeps;

/**
 * Tags a public-affecting write refreshes: `projects`, and `profile`, because the cached published profile holds the
 * hero proof stat "featured case studies" computed from the projects (PRJ-080).
 */
const PUBLIC_TAGS = [cacheTags.projects, cacheTags.profile];

/**
 * Revalidates the public tags and then the `/projects/[slug]` route as a backstop: Next can cache an entry first
 * rendered for a slug unknown at build without its data tags. The detail page and its share image render per request
 * from the tagged reads (a share image cached per slug did not follow this revalidation, PRJ-075).
 */
async function commitPublic<T>(work: () => Promise<T>): Promise<T> {
  const result = await commitAndRevalidate(PUBLIC_TAGS, work);
  try {
    revalidatePath("/projects/[slug]", "page");
  } catch (error) {
    // Outside a request (scripts, unit tests) there is no route cache to revalidate.
    console.warn("project detail pages not revalidated", error);
  }
  return result;
}

const db = (deps: ProjectServiceDeps) => deps.db ?? getDb();

/** Parses with `schema` or throws `ProjectValidationError` with field paths (PRJ-004, PRJ-006). */
function parse<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  throw new ProjectValidationError(
    result.error.issues.map((issue) => ({
      path: issue.path.map((p) => (typeof p === "number" ? p : String(p))),
      message: issue.message,
    })),
  );
}

/**
 * Published projects in `position` order (PRJ-002), cached and tagged `projects` (and `site-settings`, whose public
 * media URL the media URLs use). Visibility (home selection, listed, case study) is applied by `lib/visibility.ts`.
 */
export async function getPublishedProjects(): Promise<PublicProject[]> {
  "use cache";
  cacheTag(cacheTags.projects, cacheTags.siteSettings);
  cacheLife("max");
  return readPublishedProjects(getDb());
}

/**
 * One published project, `{ redirectTo }` for an old slug (PRJ-008), or null; cached and tagged like the list
 * (PRJ-002). Entries expire daily, so a well-formed unknown slug does not keep a cache entry forever.
 */
export async function getPublishedProjectBySlug(
  slug: string,
): Promise<PublicProject | { redirectTo: string } | null> {
  "use cache";
  cacheTag(cacheTags.projects, cacheTags.siteSettings);
  cacheLife("days");
  return readPublishedProjectBySlug(getDb(), slug);
}

export async function readAdminProjectList(
  deps: ProjectServiceDeps = {},
): Promise<AdminProjectList> {
  return readAdminProjectListRows(db(deps));
}

export async function readAdminProject(
  id: string,
  deps: ProjectServiceDeps = {},
): Promise<AdminProject | null> {
  return readAdminProjectRow(db(deps), id);
}

/**
 * Stack suggestions for the editor (PRJ-007): the stack items of the other projects, most used first. The one read
 * the editor uses, so a later slice (Tech stack) can add sources here.
 */
export async function getStackSuggestions(
  options: { excludeId?: string } = {},
  deps: ProjectServiceDeps = {},
): Promise<string[]> {
  return readStackSuggestions(db(deps), options.excludeId);
}

/** What the editor needs besides the project (PRJ-038, PRJ-039, PRJ-012). */
export type ProjectEditorContext = {
  /** Stack suggestions from the other projects (PRJ-007). */
  stackPool: string[];
  /** The Type select's options: the categories of the other projects, in list order, one per spelling (OD-139). */
  categories: string[];
  /** Published, shown, featured projects other than this one (the "more than 4 featured" helper, OD-140). */
  featuredOthers: number;
  storage: { configured: boolean; publicBaseUrl: string | null };
};

/** The editor context of `/admin/projects/new` (`excludeId` null) or of one project's edit page. */
export async function readProjectEditorContext(
  excludeId: string | null,
  deps: ProjectServiceDeps = {},
): Promise<ProjectEditorContext> {
  const database = db(deps);
  const [list, stackPool] = await Promise.all([
    readAdminProjectListRows(database),
    readStackSuggestions(database, excludeId ?? undefined),
  ]);
  const others = list.items.filter((item) => item.id !== excludeId);
  const seen = new Set<string>();
  const categories: string[] = [];
  for (const item of others) {
    const label = item.editing.category.trim();
    if (label && !seen.has(label.toLowerCase())) {
      seen.add(label.toLowerCase());
      categories.push(label);
    }
  }
  const featuredOthers = others.filter(
    (item) =>
      item.status === "published" && item.published.featured && item.published.showOnHomepage,
  ).length;
  return {
    stackPool,
    categories,
    featuredOthers,
    storage: { configured: list.storageConfigured, publicBaseUrl: list.storagePublicBaseUrl },
  };
}

/** First save of a new project (PRJ-003): a draft row at the end; nothing public changes, nothing is revalidated. */
export async function createProjectDraft(
  input: ProjectCreateInput,
  deps: ProjectServiceDeps = {},
): Promise<AdminProject> {
  return insertProject(db(deps), parse(projectCreateSchema, input));
}

/**
 * Runs a write on one project, then removes the objects it stored before and no longer stores (PRJ-013). The write
 * (and its revalidation, when `write` includes it) has finished first; cleanup never fails the write.
 */
async function withMediaCleanup<T>(
  id: string,
  deps: ProjectWriteDeps,
  label: string,
  write: () => Promise<T>,
): Promise<T> {
  const database = db(deps);
  const before = await readProjectKeys(database, id).catch(() => new Set<string>());
  const result = await write();
  if (before.size === 0) return result;
  try {
    const after = await readProjectKeys(database, id);
    await cleanupProjectMedia(before, after, deps, label);
  } catch (error) {
    console.error(`projects ${label}: media cleanup skipped`, error);
  }
  return result;
}

/** Saves the draft only (PRJ-003); never revalidates public reads. Dropped draft-only media are removed (PRJ-013). */
export async function saveProjectDraft(
  id: string,
  input: ProjectEditable,
  version: number,
  deps: ProjectWriteDeps = {},
): Promise<AdminProject> {
  const payload = parse(projectEditableSchema, input);
  return withMediaCleanup(id, deps, "draft save", () =>
    writeProjectDraft(db(deps), id, payload, version),
  );
}

/** Publishes after the blocking checks (PRJ-004) and revalidates `projects` before returning. */
export async function publishProject(
  id: string,
  input: ProjectEditable,
  version: number,
  deps: ProjectWriteDeps = {},
): Promise<AdminProject> {
  const payload = parse(projectPublishableSchema, input);
  return withMediaCleanup(id, deps, "publish", () =>
    commitPublic(() => writePublishedProject(db(deps), id, payload, version)),
  );
}

/** Discards the draft (PRJ-005); the public content is unchanged. Draft-only media are removed (PRJ-013). */
export async function discardProjectDraft(
  id: string,
  version: number,
  deps: ProjectWriteDeps = {},
): Promise<AdminProject> {
  return withMediaCleanup(id, deps, "discard", () => clearProjectDraft(db(deps), id, version));
}

/** Move to drafts (PRJ-005): removed from the site, content kept; revalidates `projects`. */
export async function unpublishProject(
  id: string,
  version: number,
  deps: ProjectServiceDeps = {},
): Promise<AdminProject> {
  return commitPublic(() => writeUnpublished(db(deps), id, version));
}

/** Duplicate (PRJ-005): a draft copy below the original; nothing public changes. */
export async function duplicateProject(
  id: string,
  deps: ProjectServiceDeps = {},
): Promise<AdminProject> {
  return insertDuplicate(db(deps), id);
}

/**
 * Deletes a project (PRJ-005) and revalidates `projects`, then removes its stored objects except keys any feature
 * still references (PRJ-013). Best effort; never fails the delete.
 */
export async function deleteProject(
  id: string,
  version: number,
  deps: ProjectWriteDeps = {},
): Promise<void> {
  const keys = await commitPublic(() => removeProject(db(deps), id, version));
  await cleanupProjectMedia(keys, new Set(), deps, "delete");
}

/** Reorders every project (PRJ-009); a stale version or a different id set is a conflict. Revalidates `projects`. */
export async function reorderProjects(
  ids: string[],
  version: number,
  deps: ProjectServiceDeps = {},
): Promise<{ orderVersion: number }> {
  const orderVersion = await commitPublic(() => writeOrder(db(deps), ids, version));
  return { orderVersion };
}

export type BulkItemResult =
  | { id: string; ok: true; version: number | null }
  | {
      id: string;
      ok: false;
      code: "version_conflict" | "not_found" | "validation_failed" | "internal";
      issues?: { path: (string | number)[]; message: string }[];
    };

/** The per-item answer for an error a single-item write threw (PRJ-023). */
function bulkFailure(id: string, error: unknown): BulkItemResult {
  if (error instanceof VersionConflictError) return { id, ok: false, code: "version_conflict" };
  if (error instanceof ProjectNotFoundError) return { id, ok: false, code: "not_found" };
  if (error instanceof ProjectValidationError)
    return { id, ok: false, code: "validation_failed", issues: error.issues };
  if (error instanceof ProjectSlugTakenError)
    return {
      id,
      ok: false,
      code: "validation_failed",
      issues: [{ path: ["slug"], message: error.message }],
    };
  // An unexpected error (database hiccup) fails this item only; its transaction rolled back, so nothing of it was
  // written, and the items before it keep their results and their cleanup.
  console.error("projects bulk: item failed", id, error);
  return { id, ok: false, code: "internal" };
}

/**
 * True for an error that says the database cannot be reached (no SQLSTATE at all: a dropped socket, a connect
 * timeout), or a SQLSTATE of class 08 (connection exception), 53 (insufficient resources) or 57P (operator
 * intervention: shutdown, crash). Any other SQLSTATE is a server answer about that one statement.
 */
function isConnectionError(error: unknown): boolean {
  const codeOf = (e: unknown) =>
    e && typeof e === "object" && typeof (e as { code?: unknown }).code === "string"
      ? (e as { code: string }).code
      : undefined;
  const code = codeOf(error) ?? codeOf((error as { cause?: unknown } | null)?.cause);
  if (!code || !/^[0-9A-Z]{5}$/.test(code)) return true;
  return code.startsWith("08") || code.startsWith("53") || code.startsWith("57P");
}

const DOMAIN_ERRORS = [
  VersionConflictError,
  ProjectNotFoundError,
  ProjectValidationError,
  ProjectSlugTakenError,
];

/**
 * Bulk publish, move to drafts or delete (PRJ-023). Each item runs the single-item write in its own transaction with
 * its own version check; a failing item never aborts the batch, and an unexpected error is that item's `internal`
 * result. After a connection error (see `isConnectionError`) the remaining items are not tried: each answers
 * `internal` at once, so a database outage cannot hold the request for a connect timeout per item. One `projects`
 * revalidation follows the batch when any item changed, then the media of the changed items are cleaned up
 * (PRJ-013). When the revalidation fails, the writes stand, the answer still carries every per-item result with
 * `revalidated: false`, and no object is deleted (a stale cached page may still show it). A deleted item answers
 * `version: null`. Publish uses the item's editing values (the draft when there is one).
 */
export async function bulkProjects(
  action: ProjectBulkAction,
  items: { id: string; version: number }[],
  deps: ProjectWriteDeps = {},
): Promise<{ results: BulkItemResult[]; revalidated?: false }> {
  const database = db(deps);
  const results: BulkItemResult[] = [];
  const cleanups: { before: Set<string>; id: string | null }[] = [];
  let unreachable = false;
  for (const item of items) {
    if (unreachable) {
      results.push({ id: item.id, ok: false, code: "internal" });
      continue;
    }
    try {
      if (action === "delete") {
        const keys = await removeProject(database, item.id, item.version);
        cleanups.push({ before: keys, id: null });
        results.push({ id: item.id, ok: true, version: null });
      } else if (action === "unpublish") {
        const state = await writeUnpublished(database, item.id, item.version);
        results.push({ id: item.id, ok: true, version: state.version });
      } else {
        const current = await readAdminProjectRow(database, item.id);
        if (!current) throw new ProjectNotFoundError();
        // A stale row is a conflict before its content is checked (the owner sees an older copy).
        if (current.version !== item.version) throw new VersionConflictError();
        const payload = parse(projectPublishableSchema, current.editing);
        const before = await readProjectKeys(database, item.id).catch(() => new Set<string>());
        const state = await writePublishedProject(database, item.id, payload, item.version);
        cleanups.push({ before, id: item.id });
        results.push({ id: item.id, ok: true, version: state.version });
      }
    } catch (error) {
      results.push(bulkFailure(item.id, error));
      if (!DOMAIN_ERRORS.some((type) => error instanceof type) && isConnectionError(error))
        unreachable = true;
    }
  }
  if (results.some((r) => r.ok)) {
    try {
      await commitPublic(async () => undefined);
    } catch (error) {
      if (!(error instanceof RevalidateFailedError)) throw error;
      console.error("projects bulk: revalidation failed; media cleanup skipped", error);
      return { results, revalidated: false };
    }
  }
  for (const { before, id } of cleanups) {
    try {
      const after = id ? await readProjectKeys(database, id) : new Set<string>();
      await cleanupProjectMedia(before, after, deps, `bulk ${action}`);
    } catch (error) {
      console.error(`projects bulk ${action}: media cleanup skipped`, error);
    }
  }
  return { results };
}
