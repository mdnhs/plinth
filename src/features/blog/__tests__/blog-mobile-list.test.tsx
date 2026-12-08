import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { useMobileAppBar } from "@/features/admin-shell/client";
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

const DRAFT = item(6, {
  status: "draft",
  title: "Zustand vs Redux for a booking flow",
  everPublished: false,
  excerpt: "",
  publishedAt: null,
  draftUpdatedAt: new Date("2026-12-08T09:00:00Z"),
  readingMinutes: 2,
});

const fixture = (over: Partial<AdminPostList> = {}): AdminPostList => ({
  items: [item(1, { pinned: true, hasDraft: true }), item(2), item(3), item(4), item(5), DRAFT],
  counts: { all: 6, published: 5, scheduled: 0, drafts: 1 },
  remaining: 0,
  nextCursor: null,
  ...over,
});

/** Below lg: `(min-width: 64rem)` does not match. */
function mobile() {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

function setup(initial: AdminPostList, search = "") {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <NuqsTestingAdapter searchParams={search} hasMemory>
      {children}
      <Toaster />
    </NuqsTestingAdapter>
  );
  return render(<BlogAdmin initial={initial} zone="UTC" now={now.toISOString()} />, { wrapper });
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const card = (title: string) =>
  screen
    .getAllByTestId("blog-mobile-card")
    .find((el) => within(el).queryByRole("link", { name: title }))!;

describe("BlogAdmin below lg (BLG-050, BLG-051; OD-198)", () => {
  beforeEach(() => {
    mobile();
    vi.spyOn(globalThis, "fetch");
    useMobileAppBar.getState().clearTrailing();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("[BLG-050] the segmented filter carries the counts and the cards show title, pin, meta, badge and ⋯", () => {
    setup(fixture());
    const filter = screen.getByRole("radiogroup", { name: "Filter posts" });
    expect(
      within(filter)
        .getAllByRole("radio")
        .map((r) => r.textContent),
    ).toEqual(["All · 6", "Published · 5", "Scheduled · 0", "Drafts · 1"]);
    expect(within(filter).getByRole("radio", { name: "All · 6" })).toBeChecked();
    // The desktop tabs and rows are not rendered below lg.
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.queryByRole("button", { name: /Load more/ })).toBeNull();
    expect(screen.getAllByTestId("blog-mobile-card")).toHaveLength(6);
    const pinned = card("Post 1");
    expect(within(pinned).getByText("Pinned")).toBeInTheDocument();
    expect(within(pinned).getByRole("link", { name: "Post 1" })).toHaveAttribute(
      "href",
      `/admin/blog/${item(1).id}`,
    );
    expect(within(pinned).getByText("Nov 12, 2026 · 6 min read")).toBeInTheDocument();
    expect(within(pinned).getByText("Published")).toBeInTheDocument();
    expect(within(pinned).getByText("Unpublished changes")).toBeInTheDocument();
    expect(
      within(pinned).getByRole("button", { name: "More actions for Post 1" }),
    ).toBeInTheDocument();
    const draft = card(DRAFT.title);
    expect(within(draft).getByText("Edited 3 hours ago · 2 min read")).toBeInTheDocument();
    expect(within(draft).getByText("Draft")).toBeInTheDocument();
    expect(within(draft).queryByText("Pinned")).toBeNull();
    // The h1 is for assistive technology (the app bar shows the title).
    expect(screen.getByRole("heading", { level: 1, name: "Blog" })).toBeInTheDocument();
  });

  it("[BLG-050] choosing a filter reads that tab", async () => {
    vi.mocked(fetch).mockResolvedValue(json(fixture({ items: [DRAFT] })));
    setup(fixture());
    fireEvent.click(screen.getByRole("radio", { name: "Drafts · 1" }));
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(vi.mocked(fetch).mock.calls[0]![0]).toBe("/api/admin/blog?tab=drafts");
    await waitFor(() => expect(screen.getAllByTestId("blog-mobile-card")).toHaveLength(1));
    expect(screen.getByRole("radio", { name: "Drafts · 1" })).toBeChecked();
  });

  it("[BLG-050] the app bar search icon opens the search field; typing reads the matches", async () => {
    vi.mocked(fetch).mockResolvedValue(json(fixture({ items: [item(2)] })));
    setup(fixture());
    expect(screen.queryByRole("searchbox", { name: "Search posts" })).toBeNull();
    const search = useMobileAppBar.getState().search;
    expect(search?.expanded).toBe(false);
    expect(search?.controls).toBeUndefined();
    act(() => search!.onClick!({ preventDefault() {} } as never));
    const field = await screen.findByRole("searchbox", { name: "Search posts" });
    expect(field).toHaveFocus();
    expect(useMobileAppBar.getState().search?.expanded).toBe(true);
    // The icon controls the row it opened.
    const controls = useMobileAppBar.getState().search?.controls;
    expect(controls).toBeTruthy();
    expect(document.getElementById(controls!)).toContainElement(field);
    fireEvent.change(field, { target: { value: "post 2" } });
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(vi.mocked(fetch).mock.calls[0]![0]).toBe("/api/admin/blog?q=post+2");
  });

  it("[BLG-050] a search in the URL opens the field at once", () => {
    setup(fixture(), "?q=redux");
    expect(screen.getByRole("searchbox", { name: "Search posts" })).toHaveValue("redux");
  });

  it("[BLG-050] Load more appends the next page", async () => {
    vi.mocked(fetch).mockResolvedValue(json(fixture({ items: [item(7)], remaining: 0 })));
    setup(fixture({ remaining: 3, nextCursor: "c1" }));
    const more = screen.getByRole("button", { name: "+ 3 older posts · Load more" });
    await act(async () => fireEvent.click(more));
    expect(vi.mocked(fetch).mock.calls[0]![0]).toBe("/api/admin/blog?cursor=c1");
    expect(screen.getAllByTestId("blog-mobile-card")).toHaveLength(7);
  });

  it("[BLG-051] ⋯ opens the actions sheet titled with the post and its Status · date, with the row menu's rows", async () => {
    setup(fixture());
    fireEvent.click(screen.getByRole("button", { name: "More actions for Post 1" }));
    const sheet = await screen.findByRole("dialog", { name: "Post 1" });
    expect(sheet).toHaveAccessibleDescription("Published · Nov 12, 2026");
    const rows = within(sheet)
      .getAllByRole("button")
      .concat(within(sheet).queryAllByRole("link"))
      .map((el) => el.textContent);
    expect(rows).toEqual(
      expect.arrayContaining([
        "View on site",
        "Copy link",
        "Duplicate",
        "Move to drafts",
        "Discard draft",
        "Delete",
        "Edit",
      ]),
    );
    expect(within(sheet).queryByText("Unschedule")).toBeNull();
    expect(within(sheet).getByRole("link", { name: "Edit" })).toHaveAttribute(
      "href",
      `/admin/blog/${item(1).id}`,
    );
  });

  it("[BLG-051] a scheduled post's sheet offers Unschedule and no View on site", async () => {
    const scheduled = item(9, {
      status: "scheduled",
      title: "Later",
      scheduledAt: new Date("2026-12-12T08:00:00Z"),
      publishedAt: new Date("2026-12-12T08:00:00Z"),
    });
    setup(fixture({ items: [scheduled] }));
    fireEvent.click(screen.getByRole("button", { name: "More actions for Later" }));
    const sheet = await screen.findByRole("dialog", { name: "Later" });
    expect(sheet).toHaveAccessibleDescription("Scheduled · Dec 12, 2026 · 08:00");
    expect(within(sheet).getByRole("button", { name: "Unschedule" })).toBeInTheDocument();
    expect(within(sheet).queryByRole("button", { name: "View on site" })).toBeNull();
    expect(within(sheet).queryByRole("button", { name: "Move to drafts" })).toBeNull();
  });

  it("[BLG-051] Duplicate from the sheet posts with the version and toasts", async () => {
    vi.mocked(fetch).mockImplementation(async (url) =>
      String(url).endsWith("/duplicate") ? json({ post: {} }) : json(fixture()),
    );
    setup(fixture());
    fireEvent.click(screen.getByRole("button", { name: "More actions for Post 2" }));
    const sheet = await screen.findByRole("dialog", { name: "Post 2" });
    await act(async () =>
      fireEvent.click(within(sheet).getByRole("button", { name: "Duplicate" })),
    );
    const call = vi.mocked(fetch).mock.calls.find(([u]) => String(u).endsWith("/duplicate"))!;
    expect(call[0]).toBe(`/api/admin/blog/${item(2).id}/duplicate`);
    expect(JSON.parse(String(call[1]!.body))).toEqual({ version: 1 });
    expect(await screen.findByText("Post duplicated")).toBeInTheDocument();
  });

  it("[BLG-051] Delete from the sheet asks first, then deletes", async () => {
    vi.mocked(fetch).mockImplementation(async (_url, init) =>
      init?.method === "DELETE" ? json({ ok: true }) : json(fixture()),
    );
    setup(fixture());
    fireEvent.click(screen.getByRole("button", { name: "More actions for Post 3" }));
    const sheet = await screen.findByRole("dialog", { name: "Post 3" });
    fireEvent.click(within(sheet).getByRole("button", { name: "Delete" }));
    const confirm = await screen.findByRole("dialog", { name: "Delete this post?" });
    expect(fetch).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(within(confirm).getByRole("button", { name: "Delete" })));
    const call = vi.mocked(fetch).mock.calls.find(([, i]) => i?.method === "DELETE")!;
    expect(call[0]).toBe(`/api/admin/blog/${item(3).id}`);
    expect(await screen.findByText("Post deleted")).toBeInTheDocument();
  });

  it("[BLG-051] Cancel on the delete confirm returns focus to the ⋯ that opened the sheet", async () => {
    setup(fixture());
    const more = screen.getByRole("button", { name: "More actions for Post 3" });
    act(() => more.focus());
    fireEvent.click(more);
    const sheet = await screen.findByRole("dialog", { name: "Post 3" });
    fireEvent.click(within(sheet).getByRole("button", { name: "Delete" }));
    const confirm = await screen.findByRole("dialog", { name: "Delete this post?" });
    fireEvent.click(within(confirm).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: "More actions for Post 3" }),
      ),
    );
  });

  it("[BLG-051] Cancel on the discard confirm returns focus to the ⋯ that opened the sheet", async () => {
    setup(fixture());
    const more = screen.getByRole("button", { name: "More actions for Post 1" });
    act(() => more.focus());
    fireEvent.click(more);
    const sheet = await screen.findByRole("dialog", { name: "Post 1" });
    fireEvent.click(within(sheet).getByRole("button", { name: "Discard draft" }));
    const confirm = await screen.findByRole("dialog", { name: /Discard/ });
    fireEvent.click(within(confirm).getByRole("button", { name: /Keep|Cancel/ }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: "More actions for Post 1" }),
      ),
    );
  });

  it("[BLG-085] the mobile list and its open sheet are axe clean", async () => {
    const { container } = setup(fixture());
    expect(await axe(container)).toHaveNoViolations();
    fireEvent.click(screen.getByRole("button", { name: "More actions for Post 1" }));
    await screen.findByRole("dialog", { name: "Post 1" });
    expect(await axe(document.body)).toHaveNoViolations();
  });
});
