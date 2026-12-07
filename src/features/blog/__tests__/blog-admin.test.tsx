import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { Toaster } from "@/shared/ui/toast";
import { BlogAdmin } from "../components/admin/blog-admin";
import type { AdminPostList, AdminPostListItem } from "../schemas/post";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/admin/blog",
}));

const now = new Date("2026-12-08T12:00:00Z");

function item(n: number, over: Partial<AdminPostListItem> = {}): AdminPostListItem {
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    slug: `post-${n}`,
    status: "published",
    title: `Post ${n}`,
    excerpt: `Excerpt ${n}`,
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

const list = (items: AdminPostListItem[], over: Partial<AdminPostList> = {}): AdminPostList => ({
  items,
  counts: { all: items.length, published: items.length, scheduled: 0, drafts: 0 },
  remaining: 0,
  nextCursor: null,
  ...over,
});

function setup(initial: AdminPostList, search = "") {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <NuqsTestingAdapter searchParams={search}>
      {children}
      <Toaster />
    </NuqsTestingAdapter>
  );
  return render(<BlogAdmin initial={initial} zone="UTC" now={now.toISOString()} />, { wrapper });
}

describe("BlogAdmin", () => {
  beforeEach(() => {
    vi.spyOn(globalThis, "fetch");
  });
  afterEach(() => vi.restoreAllMocks());

  it("[BLG-031] rows show the pin, the excerpt or its absence, the meta, the badge and the actions", () => {
    setup(
      list([
        item(1, { pinned: true, hasDraft: true }),
        item(2, {
          status: "draft",
          everPublished: false,
          excerpt: "",
          publishedAt: null,
          draftUpdatedAt: new Date("2026-12-08T09:00:00Z"),
          readingMinutes: 2,
        }),
      ]),
    );
    const rows = screen.getAllByRole("listitem");
    expect(within(rows[0]!).getByText("Pinned")).toBeInTheDocument();
    expect(within(rows[0]!).getByRole("link", { name: "Post 1" })).toHaveAttribute(
      "href",
      `/admin/blog/${item(1).id}`,
    );
    expect(within(rows[0]!).getByText("Nov 12, 2026 · 6 min read")).toBeInTheDocument();
    expect(within(rows[0]!).getByText("Unpublished changes")).toBeInTheDocument();
    expect(within(rows[0]!).getByRole("link", { name: "Edit Post 1" })).toBeInTheDocument();
    expect(
      within(rows[0]!).getByRole("button", { name: "More actions for Post 1" }),
    ).toBeInTheDocument();
    expect(within(rows[1]!).getByText("No excerpt yet")).toBeInTheDocument();
    expect(within(rows[1]!).getByText("Edited 3 hours ago · 2 min read")).toBeInTheDocument();
    expect(within(rows[1]!).getByRole("link", { name: /Continue writing/ })).toBeInTheDocument();
    expect(within(rows[1]!).queryByRole("button", { name: /More actions/ })).toBeNull();
  });

  it("[BLG-032] the footer counts the remaining posts and Load more appends the next page", async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(JSON.stringify(list([item(3)], { remaining: 0 })), {
        headers: { "content-type": "application/json" },
      }),
    );
    setup(list([item(1), item(2)], { remaining: 2, nextCursor: "c1" }));
    const more = screen.getByRole("button", { name: "+ 2 older posts · Load more" });
    await act(async () => fireEvent.click(more));
    expect(vi.mocked(fetch).mock.calls[0]![0]).toBe("/api/admin/blog?cursor=c1");
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.queryByRole("button", { name: /Load more/ })).toBeNull();
  });

  it("[BLG-034] the first run and a search without a match show their empty states", () => {
    const { unmount } = setup(list([]));
    expect(screen.getByText("No posts yet")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Write a post" })).toHaveLength(2);
    unmount();
    setup(list([], { counts: { all: 3, published: 3, scheduled: 0, drafts: 0 } }), "?q=redux");
    expect(screen.getByText("No posts match “redux”")).toBeInTheDocument();
  });

  it("[BLG-030] the tabs carry their counts and the list is axe clean", async () => {
    const { container } = setup(
      list([item(1)], { counts: { all: 6, published: 5, scheduled: 0, drafts: 1 } }),
    );
    expect(screen.getByRole("tab", { name: /All/ })).toHaveTextContent("6");
    expect(screen.getByRole("tab", { name: /Scheduled/ })).toHaveTextContent("0");
    expect(screen.getByRole("searchbox", { name: "Search posts" })).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("[BLG-032] a Load more answer that arrives after a tab change is dropped", async () => {
    const respond = (body: AdminPostList) =>
      new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
    let releaseMore: ((r: Response) => void) | undefined;
    vi.mocked(fetch).mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("cursor=")) {
        return new Promise<Response>((resolve) => {
          releaseMore = resolve;
        });
      }
      return respond(
        list([item(9, { status: "draft", everPublished: true, title: "Only draft" })]),
      );
    });
    setup(list([item(1), item(2)], { remaining: 2, nextCursor: "c1" }));
    fireEvent.click(screen.getByRole("button", { name: /Load more/ }));
    fireEvent.click(screen.getByRole("tab", { name: /Drafts/ }));
    await waitFor(() => expect(screen.getByText("Only draft")).toBeInTheDocument());
    await act(async () => releaseMore!(respond(list([item(3), item(4)]))));
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.queryByText("Post 3")).toBeNull();
  });
});
