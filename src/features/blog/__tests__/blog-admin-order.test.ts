import { describe, expect, it } from "vitest";
import type { AdminPostListItem } from "../schemas/post";
import { adminOrder } from "../server/queries";

const base: AdminPostListItem = {
  id: "00000000-0000-4000-8000-000000000000",
  slug: "x",
  status: "published",
  title: "x",
  excerpt: "",
  tags: [],
  pinned: false,
  wordCount: 0,
  readingMinutes: 1,
  publishedAt: null,
  scheduledAt: null,
  draftUpdatedAt: null,
  updatedAt: new Date("2026-01-01T00:00:00Z"),
  hasDraft: false,
  everPublished: true,
  version: 1,
};
const item = (id: string, over: Partial<AdminPostListItem>) => ({
  ...base,
  id,
  title: id,
  ...over,
});

describe("admin list order", () => {
  it("[BLG-031] pinned, scheduled (soonest first), published (newest first), then drafts (last edited first)", () => {
    const items = [
      item("draft-old", { status: "draft", draftUpdatedAt: new Date("2026-11-01T00:00:00Z") }),
      item("pub-old", { publishedAt: new Date("2026-01-01T00:00:00Z") }),
      item("sched-late", { status: "scheduled", scheduledAt: new Date("2027-02-01T00:00:00Z") }),
      item("draft-new", { status: "draft", draftUpdatedAt: new Date("2026-12-01T00:00:00Z") }),
      item("pinned", { pinned: true, publishedAt: new Date("2025-01-01T00:00:00Z") }),
      item("sched-soon", { status: "scheduled", scheduledAt: new Date("2027-01-01T00:00:00Z") }),
      item("pub-new", { publishedAt: new Date("2026-11-12T00:00:00Z") }),
    ];
    expect([...items].sort(adminOrder).map((i) => i.id)).toEqual([
      "pinned",
      "sched-soon",
      "sched-late",
      "pub-new",
      "pub-old",
      "draft-new",
      "draft-old",
    ]);
  });
});
