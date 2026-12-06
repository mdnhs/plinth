import { describe, expect, it } from "vitest";
import type { ProjectSnapshotRow } from "@/server/db/schema";
import {
  bulkTargets,
  bulkToast,
  countDirtyFields,
  draftWarning,
  filterAdminList,
  homepageIds,
  keepLocalEdits,
  listCounts,
  listFootnote,
  metaTitlePlaceholder,
  readinessChecks,
  stackSuggestions,
  statusMeta,
} from "../lib/admin";
import { emptyProjectEditable, type AdminProjectListItem } from "../schemas/project";

const cover = "uploads/2026/00000000-0000-4000-8000-000000000001-w1600.webp";

function value(over: Partial<ProjectSnapshotRow> = {}): ProjectSnapshotRow {
  return {
    ...emptyProjectEditable(),
    slug: "skyvoya",
    name: "Skyvoya",
    role: "Frontend Lead",
    year: 2025,
    liveUrl: "https://www.skyvoya.app",
    summary: "An airline booking site.",
    coverKey: cover,
    stack: ["Next.js", "Tailwind CSS", "TypeScript"],
    ...over,
  };
}

let n = 0;
function row(
  over: Partial<Omit<AdminProjectListItem, "editing">> & {
    editing?: Partial<ProjectSnapshotRow>;
  } = {},
): AdminProjectListItem {
  n += 1;
  const editing = value(over.editing);
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    slug: editing.slug,
    status: "published",
    position: n,
    hasDraft: false,
    version: 1,
    publishedAt: new Date("2026-12-01T00:00:00Z"),
    draftUpdatedAt: null,
    updatedAt: new Date("2026-12-01T00:00:00Z"),
    ...over,
    editing,
    published: over.published ?? {
      slug: editing.slug,
      featured: editing.featured,
      showOnHomepage: editing.showOnHomepage,
      showCaseStudy: editing.showCaseStudy,
    },
  };
}

describe("projects admin helpers", () => {
  it("[PRJ-030] tabs count every project, the published ones and the drafts", () => {
    expect(listCounts([row(), row(), row({ status: "draft" })])).toEqual({
      all: 3,
      published: 2,
      drafts: 1,
    });
  });

  it("[PRJ-030] the search matches the name, the live site host and the stack items, case-insensitive", () => {
    const a = row({ editing: { name: "Skyvoya" } });
    const b = row({
      editing: { name: "Tripwell", liveUrl: "https://tripwell.travel", stack: ["Zustand"] },
    });
    const c = row({
      status: "draft",
      editing: { name: "Canvasly", liveUrl: null, stack: ["Konva"] },
    });
    const list = [a, b, c];
    expect(filterAdminList(list, "all", "trip").map((i) => i.id)).toEqual([b.id]);
    expect(filterAdminList(list, "all", "TRAVEL").map((i) => i.id)).toEqual([b.id]);
    expect(filterAdminList(list, "all", "konva").map((i) => i.id)).toEqual([c.id]);
    expect(filterAdminList(list, "drafts", "").map((i) => i.id)).toEqual([c.id]);
    expect(filterAdminList(list, "published", "  ").map((i) => i.id)).toEqual([a.id, b.id]);
  });

  it("[PRJ-030] the On homepage badge follows the published home selection, never the draft", () => {
    const items = [1, 2, 3, 4, 5].map((i) =>
      row({ editing: { name: `P${i}`, featured: i === 5 } }),
    );
    const hidden = row({
      published: { slug: "x", featured: true, showOnHomepage: false, showCaseStudy: true },
    });
    const draft = row({ status: "draft", editing: { featured: true } });
    const ids = homepageIds([...items, hidden, draft]);
    // Featured first (P5), then the rest in order, at most 4; hidden and draft projects never.
    expect([...ids]).toEqual([items[4]!.id, items[0]!.id, items[1]!.id, items[2]!.id]);
  });

  it("[PRJ-030] the footer counts the shown rows and the published and draft totals", () => {
    expect(listFootnote(5, { all: 5, published: 4, drafts: 1 })).toBe(
      "Showing 5 of 5 · 4 published, 1 draft. Drafts never appear on the site.",
    );
    expect(listFootnote(2, { all: 6, published: 3, drafts: 3 })).toBe(
      "Showing 2 of 6 · 3 published, 3 drafts. Drafts never appear on the site.",
    );
  });

  it("[PRJ-031] a never-published draft names its first two failing checks; a ready one has no warning", () => {
    expect(
      draftWarning(
        row({ status: "draft", publishedAt: null, editing: { coverKey: null, summary: "" } }),
      ),
    ).toBe("Missing cover image and description");
    expect(
      draftWarning(
        row({ status: "draft", publishedAt: null, editing: { name: "", year: null, role: "" } }),
      ),
    ).toBe("Missing project name and role");
    expect(draftWarning(row({ status: "draft", publishedAt: null, editing: { year: null } }))).toBe(
      "Missing year",
    );
    expect(draftWarning(row({ status: "draft", publishedAt: null }))).toBeNull();
    // A published project, or a draft that was published before, never shows it.
    expect(draftWarning(row({ editing: { coverKey: null } }))).toBeNull();
    expect(draftWarning(row({ status: "draft", editing: { coverKey: null } }))).toBeNull();
  });

  it("[PRJ-033] bulk Publish and Move to drafts apply only to rows they change", () => {
    const live = row();
    const liveWithDraft = row({ hasDraft: true });
    const draft = row({ status: "draft" });
    const selected = [live, liveWithDraft, draft];
    expect(bulkTargets("publish", selected).map((i) => i.id)).toEqual([liveWithDraft.id, draft.id]);
    expect(bulkTargets("unpublish", selected).map((i) => i.id)).toEqual([
      live.id,
      liveWithDraft.id,
    ]);
    expect(bulkTargets("delete", selected)).toHaveLength(3);
  });

  it("[PRJ-033] the bulk toast counts successes and per-item failures, the internal code included", () => {
    const ok = (id: string) => ({ id, ok: true as const, version: 2 });
    const fail = (
      id: string,
      code: "version_conflict" | "not_found" | "validation_failed" | "internal",
    ) => ({
      id,
      ok: false as const,
      code,
    });
    expect(
      bulkToast("publish", [ok("a"), ok("b"), ok("c"), fail("d", "validation_failed")]),
    ).toEqual({
      type: "error",
      title: "3 published · 1 needs fixes",
    });
    expect(
      bulkToast("publish", [ok("a"), fail("b", "validation_failed"), fail("c", "internal")]),
    ).toEqual({
      type: "error",
      title: "1 published · 1 needs fixes · 1 failed",
    });
    // A server error or a stale version is not a content problem: it is never "needs fixes" (Task 4 review M2).
    expect(bulkToast("publish", [ok("a"), fail("b", "internal")])).toEqual({
      type: "error",
      title: "1 published · 1 failed",
    });
    expect(
      bulkToast("publish", [
        fail("a", "validation_failed"),
        fail("b", "validation_failed"),
        fail("c", "version_conflict"),
      ]),
    ).toEqual({
      type: "error",
      title: "0 published · 2 need fixes · 1 failed",
    });
    expect(bulkToast("unpublish", [ok("a"), ok("b")])).toEqual({
      type: "success",
      title: "2 moved to drafts",
    });
    expect(bulkToast("delete", [ok("a"), fail("b", "version_conflict")])).toEqual({
      type: "error",
      title: "1 deleted · 1 failed",
    });
    expect(bulkToast("delete", [fail("a", "internal")])).toEqual({
      type: "error",
      title: "0 deleted · 1 failed",
    });
  });

  it("[PRJ-037] the header meta says live with the last publish, or never published", () => {
    const now = new Date("2026-12-06T12:00:00Z");
    expect(statusMeta("published", new Date("2026-12-04T12:00:00Z"), now)).toBe(
      "Live on the site · last published 2 days ago",
    );
    expect(statusMeta("draft", null, now)).toBe("Draft · never published");
  });

  it("[PRJ-039] up to 3 stack suggestions from the pool, not already added, matching what is typed", () => {
    const pool = ["Next.js", "Zustand", "React Query", "Framer Motion", "Zod"];
    expect(stackSuggestions(pool, ["Next.js"], "")).toEqual([
      "Zustand",
      "React Query",
      "Framer Motion",
    ]);
    expect(stackSuggestions(pool, [], "zu")).toEqual(["Zustand"]);
    expect(stackSuggestions(pool, ["zustand"], "zu")).toEqual([]);
  });

  it("[PRJ-041] the meta title placeholder is Name — first clause of the summary · Full name, at most 60", () => {
    expect(metaTitlePlaceholder("Skyvoya", "An airline site, fast. And more.", "Alex Rivera")).toBe(
      "Skyvoya — An airline site · Alex Rivera",
    );
    expect(metaTitlePlaceholder("Skyvoya", "", "Alex Rivera")).toBe("Skyvoya · Alex Rivera");
    const long = metaTitlePlaceholder(
      "Skyvoya",
      "An accessible and fast airline booking website built with Next.js and Tailwind",
      "Alex Rivera",
    );
    expect(long.length).toBeLessThanOrEqual(60);
    expect(long.endsWith("…")).toBe(true);
  });

  it("[PRJ-043] Ready to publish lists the six checks; only the optional captions check is marked optional", () => {
    const checks = readinessChecks(
      value({
        details: {
          type: "doc",
          content: [{ type: "paragraph", content: [{ type: "text", text: "x" }] }],
        },
        gallery: [
          { id: "a", key: cover, variants: [], width: 1, height: 1, caption: "One" },
          { id: "b", key: cover, variants: [], width: 1, height: 1, caption: "" },
        ],
      }),
    );
    expect(checks.map((c) => [c.label, c.met, Boolean(c.optional)])).toEqual([
      ["Name, role and year", true, false],
      ["Summary fits in 2 lines (24/180)", true, false],
      ["Cover image uploaded", true, false],
      ["At least 3 stack items", true, false],
      ["Case study written", true, false],
      ["Gallery captions (1 of 2) — optional", false, true],
    ]);
    const empty = readinessChecks(emptyProjectEditable());
    expect(empty.filter((c) => !c.optional).every((c) => !c.met)).toBe(true);
  });

  it("[PRJ-044] dirty fields count the edited fields; cover variants count with the cover", () => {
    const base = value();
    expect(countDirtyFields(base, base)).toBe(0);
    expect(
      countDirtyFields(
        {
          ...base,
          name: "x",
          coverKey: null,
          coverVariants: [{ key: cover, width: 1, height: 1 }],
        },
        base,
      ),
    ).toBe(2);
  });

  it("[PRJ-044] after a save the fields edited meanwhile keep the local value", () => {
    const sent = value();
    const current = { ...sent, summary: "typed during the save" };
    const incoming = { ...sent, slug: "skyvoya-2" };
    expect(keepLocalEdits(current, sent, incoming)).toEqual({
      ...incoming,
      summary: "typed during the save",
    });
  });
});
