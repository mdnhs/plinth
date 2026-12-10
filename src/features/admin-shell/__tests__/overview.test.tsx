import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import {
  AdminProviders,
  AdminSkeletonList,
  clearOverviewSources,
  collectOverviewData,
  OfflineBanner,
  OverviewDashboard,
  registerOverviewSource,
} from "../index";

const refreshMock = vi.fn();

vi.mock("next/navigation", async (importOriginal) => ({
  // The registry passes Next prerender aborts through with the real unstable_rethrow (ADM-016).
  unstable_rethrow: (await importOriginal<typeof import("next/navigation")>()).unstable_rethrow,
  useRouter: () => ({ refresh: refreshMock, push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/admin",
}));

describe("Overview registry and OverviewDashboard", () => {
  const onLineDescriptor = Object.getOwnPropertyDescriptor(Navigator.prototype, "onLine");

  beforeEach(() => {
    clearOverviewSources();
    refreshMock.mockReset();
  });

  afterEach(() => {
    cleanup();
    clearOverviewSources();
    if (onLineDescriptor) {
      Object.defineProperty(Navigator.prototype, "onLine", onLineDescriptor);
    }
    vi.restoreAllMocks();
  });

  it("[ADM-041] [ADM-042] [ADM-044] [ADM-047] collects zero state cleanly and tolerates a failing source via Promise.allSettled", async () => {
    const empty = await collectOverviewData();
    expect(empty.stats.unreadMessages).toBe(0);
    expect(empty.stats.publishedItems).toBe(0);
    expect(empty.stats.drafts).toBe(0);
    expect(empty.completenessPercent).toBe(0);
    expect(empty.remainingChecks).toBe(0);
    expect(empty.attention).toEqual([]);
    expect(empty.activity).toEqual([]);
    expect(empty.checklist).toEqual([]);

    registerOverviewSource({
      id: "healthy-source",
      stats: () => ({ unreadMessages: 2, publishedItems: 5, drafts: 1 }),
      activity: () => [
        {
          id: "act-1",
          actor: "You",
          verb: "published",
          subject: "Plinth",
          relativeTime: "1 hour ago",
          icon: "checkmark-circle-02",
        },
      ],
      checklist: () => [
        { id: "c1", label: "Photo uploaded", done: true },
        { id: "c2", label: "Add 3 experiences", done: false },
      ],
    });

    registerOverviewSource({
      id: "broken-source",
      attention: async () => {
        throw new Error("DB timeout");
      },
    });

    const partial = await collectOverviewData();
    expect(partial.stats.unreadMessages).toBe(2);
    expect(partial.stats.publishedItems).toBe(5);
    expect(partial.stats.drafts).toBe(1);
    expect(partial.completenessPercent).toBe(50);
    expect(partial.remainingChecks).toBe(1);
    expect(partial.activity).toHaveLength(1);
    expect(partial.failedSources.attention).toEqual(["broken-source"]);
  });

  it("[BLG-080] the quick action Write a post and the mobile quick add Post open the writing editor", async () => {
    const snapshot = await collectOverviewData();
    render(
      <AdminProviders>
        <OverviewDashboard
          ownerName="Alex Rivera"
          siteUrl="https://alexrivera.dev"
          snapshot={snapshot}
        />
      </AdminProviders>,
    );
    expect(screen.getByRole("link", { name: "Write a post" })).toHaveAttribute(
      "href",
      "/admin/blog/new",
    );
    expect(screen.getByRole("link", { name: "Post" })).toHaveAttribute("href", "/admin/blog/new");
  });

  it("[ADM-040] [ADM-042] [ADM-043] [ADM-045] [ADM-046] [ADM-050] renders zero state without fake numbers, copies link, and passes axe", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const snapshot = await collectOverviewData();
    const { container } = render(
      <AdminProviders>
        <OverviewDashboard
          ownerName="Alex Rivera"
          siteUrl="https://alexrivera.dev"
          snapshot={snapshot}
        />
      </AdminProviders>,
    );

    expect(
      screen.getAllByRole("heading", { name: /^Good (morning|afternoon|evening), Alex$/, level: 1 })
        .length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Nothing needs your attention.").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("No activity yet.")).toBeVisible();
    expect(screen.getByText("0 items")).toBeVisible();
    expect(screen.getAllByText("0%").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("0 things left to finish")).toBeVisible();

    expect(screen.getByRole("link", { name: "Add experience" })).toHaveAttribute(
      "href",
      "/admin/experience",
    );
    expect(screen.getByRole("link", { name: "Write a post" })).toHaveAttribute(
      "href",
      "/admin/blog/new",
    );
    expect(screen.getByRole("link", { name: "Edit hero" })).toHaveAttribute(
      "href",
      "/admin/profile",
    );

    fireEvent.click(screen.getByRole("button", { name: "Copy portfolio link" }));
    expect(writeText).toHaveBeenCalledWith("https://alexrivera.dev");
    expect(await screen.findByText("Portfolio link copied")).toBeVisible();

    expect(await axe(container)).toHaveNoViolations();
  });

  it("[ADM-061] an empty attention card uses the DSN EmptyState (icon, title, explanation)", async () => {
    render(
      <AdminProviders>
        <OverviewDashboard
          ownerName="Owner"
          siteUrl="https://example.test"
          snapshot={await collectOverviewData()}
        />
      </AdminProviders>,
    );
    const attention = document.querySelector('[data-slot="overview-attention"]')!;
    const empty = attention.querySelector('[data-slot="empty-state"]')!;
    expect(empty).not.toBeNull();
    expect(empty.querySelector("svg")).not.toBeNull();
    expect(empty).toHaveTextContent("Nothing needs your attention.");
    expect(empty).toHaveTextContent(
      "New messages, unfinished drafts, and missing media alerts show up here.",
    );
  });

  it("[MSG-090] a visitor's name in an attention detail and an activity actor is isolated in <bdi>, so a right-to-left name cannot reorder the line", async () => {
    const name = "سارة أحمد";
    registerOverviewSource({
      id: "visitor",
      attention: () => [
        {
          id: "unread",
          title: "1 unread message",
          detailName: name,
          detail: "Hello there",
          actionLabel: "Reply",
          href: "/admin/messages?id=x",
          icon: "inbox",
        },
      ],
      activity: () => [
        {
          id: "received",
          actor: name,
          verb: "sent a message via",
          subject: "Let’s Talk",
          relativeTime: "1 hour ago",
          icon: "inbox",
        },
      ],
    });
    render(
      <AdminProviders>
        <OverviewDashboard
          ownerName="Owner"
          siteUrl="https://example.test"
          snapshot={await collectOverviewData()}
        />
      </AdminProviders>,
    );
    // Desktop and mobile attention rows, and the activity row: the name alone inside <bdi>, the rest outside it.
    const isolated = [...document.querySelectorAll("bdi")].filter((el) => el.textContent === name);
    expect(isolated.length).toBeGreaterThanOrEqual(3);
    for (const bdi of isolated) expect(bdi.parentElement!.textContent).not.toBe(name);
    const row = document.querySelector('[data-slot="overview-attention-row"]')!;
    expect(row.textContent).toContain(`${name} · Hello there`);
    const event = document.querySelector('[data-slot="overview-event"]')!;
    expect(event.textContent).toContain(`${name} sent a message via Let’s Talk`);
  });

  it("[ADM-045] recent activity rows follow Figma 90:1266: no dividers, 22px rows, gap 16, padding 16/20/20", async () => {
    registerOverviewSource({
      id: "activity",
      activity: () => [
        {
          id: "a",
          actor: "You",
          verb: "published",
          subject: "a role",
          relativeTime: "2 days ago",
          icon: "checkmark-circle-02",
        },
        {
          id: "b",
          actor: "You",
          verb: "updated",
          subject: "the hero",
          relativeTime: "1 week ago",
          icon: "user",
        },
      ],
    });
    render(
      <AdminProviders>
        <OverviewDashboard
          ownerName="Owner"
          siteUrl="https://example.test"
          snapshot={await collectOverviewData()}
        />
      </AdminProviders>,
    );
    const timeline = document.querySelector('[data-slot="overview-timeline"]')!;
    expect(timeline.className).toContain("gap-space-4");
    expect(timeline.className).toContain("pt-space-4");
    expect(timeline.className).toContain("pb-space-5");
    expect(timeline.className).toContain("px-space-5");
    expect(timeline.className).not.toContain("divide-y");
    const events = timeline.querySelectorAll('[data-slot="overview-event"]');
    expect(events).toHaveLength(2);
    for (const event of events) {
      expect(event.className).toContain("h-[22px]");
      expect(event.className).toContain("gap-space-3");
      expect(event.querySelector("svg")!.getAttribute("width")).toBe("16");
    }
  });

  it("[MSG-085] attention items with a higher priority come first (unread messages are drawn first, 90:1188); equal ones keep their order", async () => {
    const item = (id: string, priority?: number) => ({
      id,
      title: id,
      detail: "",
      actionLabel: "Go",
      href: "/admin",
      icon: "inbox" as const,
      ...(priority === undefined ? {} : { priority }),
    });
    registerOverviewSource({ id: "a", attention: () => [item("a1"), item("a2")] });
    registerOverviewSource({ id: "m", attention: () => [item("m1", 10)] });
    registerOverviewSource({ id: "b", attention: () => [item("b1")] });
    const data = await collectOverviewData();
    expect(data.attention.map((i) => i.id)).toEqual(["m1", "a1", "a2", "b1"]);
  });

  it("[ADM-043] the first attention action is Primary and the others Outline, each with a 34px icon tile", async () => {
    registerOverviewSource({
      id: "attention",
      attention: () => [
        {
          id: "1",
          title: "First",
          detail: "d",
          actionLabel: "Reply",
          href: "/admin/messages",
          icon: "inbox",
          tone: "brand",
        },
        {
          id: "2",
          title: "Second",
          detail: "d",
          actionLabel: "Continue",
          href: "/admin/blog",
          icon: "pencil-edit-02",
        },
      ],
    });
    render(
      <AdminProviders>
        <OverviewDashboard
          ownerName="Owner"
          siteUrl="https://example.test"
          snapshot={await collectOverviewData()}
        />
      </AdminProviders>,
    );
    const rows = document.querySelectorAll('[data-slot="overview-attention-row"]');
    expect(rows[0]!.querySelector('[data-slot="button"]')).toHaveAttribute(
      "data-variant",
      "primary",
    );
    expect(rows[1]!.querySelector('[data-slot="button"]')).toHaveAttribute(
      "data-variant",
      "outline",
    );
    for (const row of rows) {
      expect(row.className).toContain("pr-space-4");
      expect(row.querySelector('[data-slot="overview-attention-icon"]')!.className).toContain(
        "size-[34px]",
      );
    }
    // Figma tones: the brand item on success-subtle, the others on muted with a foreground icon.
    expect(rows[0]!.querySelector('[data-slot="overview-attention-icon"]')!.className).toContain(
      "bg-success-subtle",
    );
    expect(rows[1]!.querySelector('[data-slot="overview-attention-icon"]')!.className).toContain(
      "text-foreground",
    );
  });

  it("[ADM-047] [ADM-062] [ADM-064] renders card retry row on source failure, loading skeleton rows, and offline banner", async () => {
    registerOverviewSource({
      id: "broken",
      attention: () => {
        throw new Error("boom");
      },
    });
    const snapshot = await collectOverviewData();

    render(
      <AdminProviders>
        <OfflineBanner />
        <OverviewDashboard ownerName="Alex" siteUrl="https://alexrivera.dev" snapshot={snapshot} />
        <AdminSkeletonList />
      </AdminProviders>,
    );

    expect(screen.getAllByText("Couldn't load this. Retry").length).toBeGreaterThanOrEqual(1);
    fireEvent.click(screen.getAllByRole("button", { name: "Retry" })[0]!);
    expect(refreshMock).toHaveBeenCalled();

    expect(document.querySelectorAll('[data-slot="skeleton-row"]').length).toBe(4);

    Object.defineProperty(Navigator.prototype, "onLine", {
      configurable: true,
      get: () => false,
    });
    fireEvent(window, new Event("offline"));
    expect(
      await screen.findByText(
        /You’re offline\. Changes can’t be saved until your connection returns\./,
      ),
    ).toBeVisible();
  });
});
