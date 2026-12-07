import { describe, expect, it } from "vitest";
import {
  bodyWords,
  draftFieldErrors,
  emptyListCopy,
  followsTitle,
  keepLocalEdits,
  listRowAction,
  listRowCaption,
  listRowMeta,
  mobileSheetSubtitle,
  publishDateLabel,
  publishProblems,
  savedAgo,
  saveStatusLine,
  scheduledToast,
  slugForTitle,
  timeSteps,
  toDraftPayload,
  zonedInstant,
  zonedParts,
} from "../lib/admin";
import { emptyPostSnapshot, type AdminPostListItem } from "../schemas/post";

const now = new Date("2026-12-08T12:00:00Z");

function item(over: Partial<AdminPostListItem> = {}): AdminPostListItem {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    slug: "a-post",
    status: "published",
    title: "A post",
    excerpt: "An excerpt",
    tags: [],
    pinned: false,
    wordCount: 1100,
    readingMinutes: 6,
    publishedAt: new Date("2026-11-12T12:00:00Z"),
    scheduledAt: null,
    draftUpdatedAt: null,
    updatedAt: new Date("2026-11-12T12:00:00Z"),
    hasDraft: false,
    everPublished: true,
    version: 1,
    ...over,
  };
}

const doc = (text: string) => ({
  type: "doc" as const,
  content: [{ type: "paragraph" as const, content: [{ type: "text" as const, text }] }],
});

describe("blog admin lib", () => {
  it("[BLG-051] the mobile actions sheet subtitle is the status and the date", () => {
    expect(mobileSheetSubtitle(item(), now, "UTC")).toBe("Published · Nov 12, 2026");
    expect(
      mobileSheetSubtitle(
        item({
          status: "scheduled",
          scheduledAt: new Date("2026-12-12T08:00:00Z"),
          publishedAt: new Date("2026-12-12T08:00:00Z"),
        }),
        now,
        "Europe/Berlin",
      ),
    ).toBe("Scheduled · Dec 12, 2026 · 09:00");
    expect(
      mobileSheetSubtitle(
        item({
          status: "draft",
          publishedAt: null,
          draftUpdatedAt: new Date("2026-12-08T09:00:00Z"),
        }),
        now,
        "UTC",
      ),
    ).toBe("Draft · Edited 3 hours ago");
  });

  it("[BLG-031] a public row reads its date and reading time in the site zone", () => {
    expect(listRowMeta(item(), now, "UTC")).toBe("Nov 12, 2026 · 6 min read");
  });

  it("[BLG-031] a scheduled row reads its date and time in the site zone", () => {
    const scheduled = item({
      status: "scheduled",
      scheduledAt: new Date("2026-12-12T08:00:00Z"),
      publishedAt: new Date("2026-12-12T08:00:00Z"),
      readingMinutes: 3,
    });
    expect(listRowMeta(scheduled, now, "Europe/Berlin")).toBe(
      "Scheduled for Dec 12, 2026 · 09:00 · 3 min read",
    );
  });

  it("[BLG-031] a draft row reads the relative edit time", () => {
    const draft = item({
      status: "draft",
      publishedAt: null,
      everPublished: false,
      draftUpdatedAt: new Date("2026-12-08T09:00:00Z"),
      readingMinutes: 2,
    });
    expect(listRowMeta(draft, now, "UTC")).toBe("Edited 3 hours ago · 2 min read");
  });

  it("[BLG-031] a never-published draft offers Continue writing, the others Edit and More", () => {
    expect(listRowAction(item({ status: "draft", everPublished: false }))).toBe("continue");
    expect(listRowAction(item({ status: "draft", everPublished: true }))).toBe("edit");
    expect(listRowAction(item({ status: "scheduled" }))).toBe("edit");
    expect(listRowAction(item())).toBe("edit");
  });

  it("[BLG-031] a public post with a saved draft shows the Unpublished changes caption", () => {
    expect(listRowCaption(item({ hasDraft: true }))).toBe("Unpublished changes");
    expect(listRowCaption(item())).toBeNull();
    expect(listRowCaption(item({ status: "draft", hasDraft: true }))).toBeNull();
  });

  it("[BLG-034] empty copy for the first run, each tab and a search", () => {
    expect(emptyListCopy("all", "", 0).title).toBe("No posts yet");
    expect(emptyListCopy("published", "", 3).title).toBe("No published posts");
    expect(emptyListCopy("scheduled", "", 3).title).toBe("No scheduled posts");
    expect(emptyListCopy("drafts", "", 3).title).toBe("No drafts");
    expect(emptyListCopy("all", " redux ", 3).title).toBe("No posts match “redux”");
  });

  it("[BLG-041] the status line copy of each autosave state", () => {
    expect(saveStatusLine({ kind: "saving" }, now)).toBe("Saving…");
    expect(
      saveStatusLine({ kind: "saved", savedAt: new Date(now.getTime() - 12_000), words: 412 }, now),
    ).toBe("Draft saved · 12 seconds ago · 412 words");
    expect(saveStatusLine({ kind: "offline" }, now)).toBe("Unsaved changes · offline");
    expect(saveStatusLine({ kind: "error" }, now)).toBe("Couldn't save");
    expect(saveStatusLine({ kind: "too_large" }, now)).toBe("This post is too large to save");
    expect(saveStatusLine({ kind: "dirty" }, now)).toBe("Unsaved changes");
  });

  it("[BLG-041] the relative save time ticks in seconds, then minutes", () => {
    expect(savedAgo(new Date(now.getTime() - 1_000), now)).toBe("1 second ago");
    expect(savedAgo(new Date(now.getTime() - 59_000), now)).toBe("59 seconds ago");
    expect(savedAgo(new Date(now.getTime() - 120_000), now)).toBe("2 minutes ago");
    expect(savedAgo(new Date(now.getTime() + 500), now)).toBe("just now");
  });

  it("[BLG-045] the body word count follows the shared counter", () => {
    expect(bodyWords(doc("one two three"))).toBe(3);
    expect(bodyWords(emptyPostSnapshot().body)).toBe(0);
  });

  it("[BLG-042] publish problems name the blocking fields in the drawn order", () => {
    const value = { ...emptyPostSnapshot("x"), title: "T", body: doc("words here") };
    expect(publishProblems(value, 2)).toEqual({ excerpt: "Excerpt is required" });
    expect(Object.keys(publishProblems(emptyPostSnapshot("x"), 0))).toEqual([
      "title",
      "excerpt",
      "body",
    ]);
    expect(publishProblems({ ...value, excerpt: "E" }, 2)).toEqual({});
  });

  it("[BLG-039] client validation maps the shared schema's issues to fields", () => {
    const errors = draftFieldErrors({
      ...emptyPostSnapshot("ok"),
      excerpt: "x".repeat(161),
      tags: ["a", "b", "c", "d", "e", "f"],
      slug: "Bad Slug",
    });
    expect(errors.excerpt).toMatch(/160/);
    expect(errors.tags).toMatch(/at most 5/);
    expect(errors.slug).toMatch(/lowercase/);
    expect(draftFieldErrors(emptyPostSnapshot("ok"))).toEqual({});
  });

  it("[BLG-041] the draft payload keeps the last valid slug while the typed one is invalid", () => {
    const value = { ...emptyPostSnapshot("Bad Slug"), title: "Hello" };
    expect(toDraftPayload(value, "hello").slug).toBe("hello");
    expect(toDraftPayload({ ...value, slug: "good" }, "hello").slug).toBe("good");
  });

  it("[BLG-039] the slug follows the title of a never-published post until edited", () => {
    expect(slugForTitle("Zustand vs Redux: a booking flow")).toBe(
      "zustand-vs-redux-a-booking-flow",
    );
    expect(slugForTitle("")).toBe("untitled");
    expect(followsTitle({ slug: "untitled-2", title: "" }, false)).toBe(true);
    expect(followsTitle({ slug: "hello-world-3", title: "Hello world" }, false)).toBe(true);
    expect(followsTitle({ slug: "my-own", title: "Hello world" }, false)).toBe(false);
    expect(followsTitle({ slug: "hello-world", title: "Hello world" }, true)).toBe(false);
  });

  it("[BLG-041] a save answer keeps what the owner changed meanwhile", () => {
    const sent = { ...emptyPostSnapshot("a"), title: "A" };
    const prev = { ...sent, excerpt: "typed meanwhile" };
    const saved = { ...sent, slug: "a-2" };
    const merged = keepLocalEdits(prev, sent, saved);
    expect(merged.excerpt).toBe("typed meanwhile");
    expect(merged.slug).toBe("a-2");
  });

  it("[BLG-043] a date and time in the site zone become one instant, and back", () => {
    expect(zonedInstant("2026-12-12", "09:00", "Europe/Berlin")).toBe("2026-12-12T08:00:00.000Z");
    expect(zonedInstant("2026-07-12", "09:00", "Europe/Berlin")).toBe("2026-07-12T07:00:00.000Z");
    expect(zonedInstant("2026-12-12", "09:00", "UTC")).toBe("2026-12-12T09:00:00.000Z");
    expect(zonedParts("2026-12-12T08:00:00.000Z", "Europe/Berlin")).toEqual({
      date: "2026-12-12",
      time: "09:00",
    });
    expect(zonedInstant("2026-13-40", "09:00", "UTC")).toBeNull();
  });

  it("[BLG-043] the time input offers 15-minute steps", () => {
    const steps = timeSteps();
    expect(steps).toHaveLength(96);
    expect(steps.slice(0, 3)).toEqual(["00:00", "00:15", "00:30"]);
    expect(steps.at(-1)).toBe("23:45");
  });

  it("[BLG-043] the schedule toast and the Publish date label read in the site zone", () => {
    expect(scheduledToast("2026-12-12T08:00:00.000Z", "Europe/Berlin")).toBe(
      "Post scheduled for Dec 12, 2026 · 09:00",
    );
    expect(publishDateLabel(null, "UTC")).toBe("When I click Publish");
    expect(publishDateLabel("2026-07-09T08:30:00.000Z", "UTC")).toBe("Jul 09, 2026 · 08:30");
  });
});
