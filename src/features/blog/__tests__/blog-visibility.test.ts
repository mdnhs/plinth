import { describe, expect, it } from "vitest";
import { blogCacheLife, isPublic, nextDueAt, publicPosts, scheduleIssue } from "../lib/visibility";

const now = new Date("2026-12-07T12:00:00Z");
const at = (iso: string) => new Date(iso);

const row = (
  id: string,
  status: "draft" | "scheduled" | "published",
  publishedAt: string | null,
  extra: { pinned?: boolean; scheduledAt?: string | null } = {},
) => ({
  id,
  status,
  publishedAt: publishedAt ? at(publishedAt) : null,
  scheduledAt: extra.scheduledAt ? at(extra.scheduledAt) : null,
  pinned: extra.pinned ?? false,
});

describe("blog visibility", () => {
  it("[BLG-008] published is public, a draft never, a scheduled post only once its time has come", () => {
    expect(isPublic({ status: "published", scheduledAt: null }, now)).toBe(true);
    expect(isPublic({ status: "draft", scheduledAt: null }, now)).toBe(false);
    expect(isPublic({ status: "draft", scheduledAt: at("2026-12-01T00:00:00Z") }, now)).toBe(false);
    expect(isPublic({ status: "scheduled", scheduledAt: at("2026-12-07T12:00:01Z") }, now)).toBe(
      false,
    );
    expect(isPublic({ status: "scheduled", scheduledAt: at("2026-12-07T12:00:00Z") }, now)).toBe(
      true,
    );
    expect(isPublic({ status: "scheduled", scheduledAt: "2026-12-07T11:00:00Z" }, now)).toBe(true);
  });

  it("[BLG-008] the same scheduled post turns public when the injected clock passes its time", () => {
    const post = { status: "scheduled", scheduledAt: at("2026-12-07T12:05:00Z") };
    expect(isPublic(post, at("2026-12-07T12:04:59Z"))).toBe(false);
    expect(isPublic(post, at("2026-12-07T12:05:00Z"))).toBe(true);
  });

  it("[BLG-008] the next due time is the earliest scheduled time still ahead", () => {
    const posts = [
      { status: "scheduled", scheduledAt: at("2026-12-09T00:00:00Z") },
      { status: "scheduled", scheduledAt: at("2026-12-08T00:00:00Z") },
      { status: "scheduled", scheduledAt: at("2026-12-01T00:00:00Z") },
      { status: "published", scheduledAt: null },
    ];
    expect(nextDueAt(posts, now)).toEqual(at("2026-12-08T00:00:00Z"));
    expect(nextDueAt([{ status: "published", scheduledAt: null }], now)).toBeNull();
  });

  it("[BLG-008] public posts leave out drafts and future schedules and order pinned, newest, then id", () => {
    const rows = [
      row("b", "published", "2026-11-01T00:00:00Z"),
      row("a", "published", "2026-11-01T00:00:00Z"),
      row("c", "published", "2026-10-01T00:00:00Z", { pinned: true }),
      row("d", "draft", null),
      row("e", "scheduled", "2026-12-08T00:00:00Z", { scheduledAt: "2026-12-08T00:00:00Z" }),
      row("f", "scheduled", "2026-12-07T11:00:00Z", { scheduledAt: "2026-12-07T11:00:00Z" }),
    ];
    expect(publicPosts(rows, now).map((r) => r.id)).toEqual(["c", "f", "a", "b"]);
  });

  it("[BLG-008] cacheLife is max without a waiting post, else the seconds to the next due time within 60..900", () => {
    const sched = (iso: string) => ({ status: "scheduled", scheduledAt: at(iso) });
    expect(blogCacheLife([{ status: "published", scheduledAt: null }], now)).toBe("max");
    expect(blogCacheLife([sched("2026-12-07T12:05:00Z")], now)).toMatchObject({ revalidate: 300 });
    expect(blogCacheLife([sched("2026-12-07T12:00:10Z")], now)).toMatchObject({ revalidate: 60 });
    expect(blogCacheLife([sched("2026-12-08T12:00:00Z")], now)).toMatchObject({ revalidate: 900 });
    const life = blogCacheLife([sched("2026-12-07T12:05:00Z")], now);
    // A long expire keeps the pages prerendered (a short one would make them dynamic).
    expect(life !== "max" && life.expire >= 3600).toBe(true);
  });

  it("[BLG-006] a schedule must be 1 minute to 1 year after the injected clock", () => {
    const plus = (ms: number) => new Date(now.getTime() + ms);
    expect(scheduleIssue(plus(59_000), now)).toBe("Choose a time at least 1 minute ahead");
    expect(scheduleIssue(plus(-1), now)).toBe("Choose a time at least 1 minute ahead");
    expect(scheduleIssue(plus(60_000), now)).toBeNull();
    expect(scheduleIssue(at("2027-12-07T12:00:00Z"), now)).toBeNull();
    expect(scheduleIssue(at("2027-12-07T12:00:01Z"), now)).toBe(
      "Choose a time within the next year",
    );
  });
});
