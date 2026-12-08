import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { LeaveDialog, useMobileAppBar, useUnsavedChanges } from "@/features/admin-shell/client";
import { Toaster, toast } from "@/shared/ui/toast";
import { TooltipProvider } from "@/shared/ui/tooltip";
import { PostEditor, type PostEditorProps } from "../components/admin/post-editor";
import { emptyPostSnapshot, type AdminPost } from "../schemas/post";

const refresh = vi.fn();
const push = vi.fn();
const PATH = "/admin/blog/00000000-0000-4000-8000-000000000001";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh, push, replace: vi.fn() }),
  usePathname: () => PATH,
}));
// The Tiptap canvas is covered by the RTE tests; a textarea stands in for it (as post-editor.test.tsx).
vi.mock("@/shared/ui/rich-text-editor", () => ({
  RichTextEditor: ({ label, onChange }: { label: string; onChange: (doc: unknown) => void }) => (
    <textarea
      aria-label={label}
      onChange={(e) =>
        onChange({
          type: "doc",
          content: [{ type: "paragraph", content: [{ type: "text", text: e.target.value }] }],
        })
      }
    />
  ),
}));

const ID = "00000000-0000-4000-8000-000000000001";

const words = (text: string) => ({
  type: "doc" as const,
  content: [{ type: "paragraph" as const, content: [{ type: "text" as const, text }] }],
});

function post(over: Partial<AdminPost> = {}): AdminPost {
  const editing = { ...emptyPostSnapshot("zustand-vs-redux"), title: "Zustand vs Redux" };
  return {
    id: ID,
    status: "draft",
    editing,
    published: editing,
    hasDraft: true,
    wordCount: 0,
    version: 2,
    publishedAt: null,
    scheduledAt: null,
    firstPublishedAt: null,
    draftUpdatedAt: new Date("2026-12-08T09:00:00Z"),
    updatedAt: new Date("2026-12-08T09:00:00Z"),
    pinnedOther: null,
    storagePublicBaseUrl: "https://media.example",
    storageConfigured: true,
    ...over,
  };
}

/** A post that passes the blocking checks (title, excerpt, words). */
const ready = () =>
  post({
    editing: {
      ...post().editing,
      excerpt: "Why we split the booking flow.",
      body: words("Some words here"),
    },
    wordCount: 3,
  });

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function setup(props: Partial<PostEditorProps> = {}) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <TooltipProvider>
      {children}
      <LeaveDialog />
      <Toaster />
    </TooltipProvider>
  );
  return render(
    <PostEditor
      post={post()}
      storage={{ configured: true, publicBaseUrl: "https://media.example" }}
      siteHost="alexrivera.dev"
      ownerName="Alex Rivera"
      zone="UTC"
      {...props}
    />,
    { wrapper },
  );
}

type Call = { url: string; method: string; body: unknown };

describe("PostEditor below lg (BLG-052, BLG-053; OD-198)", () => {
  let calls: Call[];
  let answer: (call: Call) => Response | Promise<Response>;
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query: string) => ({
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    refresh.mockClear();
    push.mockClear();
    useUnsavedChanges.getState().reset();
    useMobileAppBar.getState().clearTrailing();
    act(() => toast.dismissAll());
    window.history.replaceState(null, "", PATH);
    calls = [];
    answer = () => json(200, { tags: [] });
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const call = {
        url: String(input),
        method: init?.method ?? "GET",
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
      };
      calls.push(call);
      return answer(call);
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  const writes = () => calls.filter((c) => c.method !== "GET");
  const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
  const bar = () => screen.getByTestId("blog-mobile-action-bar");
  const statusText = () =>
    bar().querySelector('[data-slot="blog-save-status-text"]')?.textContent ?? "";
  const savedAnswer = (call: Call) => {
    if (call.method === "PUT") {
      const sent = (call.body as { post: AdminPost["editing"] }).post;
      return json(200, { post: post({ editing: sent, version: 3 }) });
    }
    return json(200, { tags: [] });
  };

  it("[BLG-052] the canvas is full width with Post settings below it and the action bar; no editor bar or column", () => {
    setup();
    expect(screen.queryByRole("link", { name: "All posts" })).toBeNull();
    expect(screen.getByRole("textbox", { name: "Post title" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Post body" })).toBeInTheDocument();
    // The settings column lives in the sheet only.
    expect(screen.queryByRole("textbox", { name: /Excerpt/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Post settings" })).toBeInTheDocument();
    expect(within(bar()).getByRole("button", { name: "Schedule" })).toBeInTheDocument();
    expect(within(bar()).getByRole("button", { name: "Publish" })).toBeInTheDocument();
    expect(statusText()).toMatch(/^Draft saved · /);
    expect(screen.getByRole("heading", { level: 1, name: "Edit post" })).toBeInTheDocument();
  });

  it("[BLG-052] Post settings opens the settings as a bottom sheet; its edits autosave", async () => {
    answer = savedAnswer;
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Post settings" }));
    const sheet = await screen.findByRole("dialog", { name: "Post settings" });
    const excerpt = within(sheet).getByRole("textbox", { name: /Excerpt/ });
    expect(within(sheet).getByRole("textbox", { name: /URL slug/ })).toBeInTheDocument();
    fireEvent.change(excerpt, { target: { value: "A new excerpt" } });
    fireEvent.click(within(sheet).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog", { name: "Post settings" })).toBeNull();
    await wait(2100);
    const put = writes().find((c) => c.method === "PUT")!;
    expect((put.body as { post: { excerpt: string } }).post.excerpt).toBe("A new excerpt");
  });

  it("[BLG-052] the app bar eye is Preview: enabled for a saved post, it saves first and opens the preview", async () => {
    const open = vi.fn(() => ({ location: { href: "" }, close: vi.fn() }));
    vi.stubGlobal("open", open);
    setup();
    await wait(10);
    const trailing = useMobileAppBar.getState().trailing!;
    expect(trailing.disabled).toBe(false);
    await act(async () => trailing.onClick!({ preventDefault() {} } as never));
    await wait(10);
    expect(open).toHaveBeenCalledWith("about:blank", "_blank");
    const tab = open.mock.results[0]!.value as { location: { href: string } };
    expect(tab.location.href).toBe(`/admin/blog/${ID}/preview`);
  });

  it("[BLG-052] the eye is disabled for a new post until its first save", async () => {
    setup({ post: null });
    await wait(10);
    expect(useMobileAppBar.getState().trailing?.disabled).toBe(true);
  });

  it("[BLG-052] Schedule in the action bar opens the schedule sheet and schedules the post", async () => {
    answer = (call) =>
      call.url.endsWith("/schedule")
        ? json(200, {
            post: ready().editing && {
              ...ready(),
              status: "scheduled",
              scheduledAt: (call.body as { at: string }).at,
              version: 3,
            },
          })
        : json(200, { tags: [] });
    setup({ post: ready() });
    fireEvent.click(within(bar()).getByRole("button", { name: "Schedule" }));
    const sheet = await screen.findByRole("dialog", { name: "Schedule post" });
    fireEvent.change(within(sheet).getByLabelText("Date"), { target: { value: "2027-01-10" } });
    fireEvent.change(within(sheet).getByLabelText("Time"), { target: { value: "09:00" } });
    await act(async () =>
      fireEvent.click(within(sheet).getByRole("button", { name: "Schedule post" })),
    );
    await wait(50);
    const call = writes().find((c) => c.url.endsWith("/schedule"))!;
    expect(call.body).toEqual({ version: 2, at: "2027-01-10T09:00:00.000Z" });
    expect(screen.queryByRole("dialog", { name: "Schedule post" })).toBeNull();
    expect(within(bar()).getByRole("button", { name: "Unschedule" })).toBeInTheDocument();
  });

  it("[BLG-052] Escape on the settings sheet returns focus to Post settings", async () => {
    setup();
    const button = screen.getByRole("button", { name: "Post settings" });
    act(() => button.focus());
    fireEvent.click(button);
    const sheet = await screen.findByRole("dialog", { name: "Post settings" });
    fireEvent.keyDown(sheet, { key: "Escape" });
    await wait(50);
    expect(screen.queryByRole("dialog", { name: "Post settings" })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Post settings" }));
  });

  it("[BLG-052] a sheet opened by a blocked Publish returns focus to Publish when it closes", async () => {
    setup({
      post: post({ editing: { ...post().editing, body: words("Some words") }, wordCount: 2 }),
    });
    const publish = within(bar()).getByRole("button", { name: "Publish" });
    act(() => publish.focus());
    fireEvent.click(publish);
    await wait(100);
    const sheet = await screen.findByRole("dialog", { name: "Post settings" });
    fireEvent.click(within(sheet).getByRole("button", { name: "Close" }));
    await wait(50);
    expect(document.activeElement).toBe(within(bar()).getByRole("button", { name: "Publish" }));
  });

  it("[BLG-052] ?focus=meta-title: closing the sheet it opened focuses Post settings", async () => {
    setup({ focus: "meta-title" });
    await wait(100);
    const sheet = await screen.findByRole("dialog", { name: "Post settings" });
    fireEvent.keyDown(sheet, { key: "Escape" });
    await wait(50);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Post settings" }));
  });

  it("[BLG-052] Escape on the schedule sheet returns focus to Schedule", async () => {
    setup({ post: ready() });
    const link = within(bar()).getByRole("button", { name: "Schedule" });
    act(() => link.focus());
    fireEvent.click(link);
    const sheet = await screen.findByRole("dialog", { name: "Schedule post" });
    fireEvent.keyDown(sheet, { key: "Escape" });
    await wait(50);
    expect(document.activeElement).toBe(within(bar()).getByRole("button", { name: "Schedule" }));
  });

  it("[BLG-052] after a completed schedule focus lands on Unschedule, once the request is done", async () => {
    let release: () => void = () => {};
    answer = (call) =>
      call.url.endsWith("/schedule")
        ? new Promise((resolve) => {
            release = () =>
              resolve(
                json(200, {
                  post: {
                    ...ready(),
                    status: "scheduled",
                    scheduledAt: (call.body as { at: string }).at,
                    version: 3,
                  },
                }),
              );
          })
        : json(200, { tags: [] });
    setup({ post: ready() });
    const link = within(bar()).getByRole("button", { name: "Schedule" });
    act(() => link.focus());
    fireEvent.click(link);
    const sheet = await screen.findByRole("dialog", { name: "Schedule post" });
    fireEvent.change(within(sheet).getByLabelText("Date"), { target: { value: "2027-01-10" } });
    await act(async () =>
      fireEvent.click(within(sheet).getByRole("button", { name: "Schedule post" })),
    );
    await wait(50);
    // The link is disabled while the request runs: focus waits for it.
    await act(async () => release());
    await wait(50);
    expect(document.activeElement).toBe(within(bar()).getByRole("button", { name: "Unschedule" }));
  });

  it("[BLG-052] a pending focus return is dropped when the owner moved focus while the request ran", async () => {
    let release: () => void = () => {};
    answer = (call) =>
      call.url.endsWith("/schedule")
        ? new Promise((resolve) => {
            release = () =>
              resolve(
                json(200, {
                  post: {
                    ...ready(),
                    status: "scheduled",
                    scheduledAt: (call.body as { at: string }).at,
                    version: 3,
                  },
                }),
              );
          })
        : json(200, { tags: [] });
    setup({ post: ready() });
    const link = within(bar()).getByRole("button", { name: "Schedule" });
    act(() => link.focus());
    fireEvent.click(link);
    const sheet = await screen.findByRole("dialog", { name: "Schedule post" });
    fireEvent.change(within(sheet).getByLabelText("Date"), { target: { value: "2027-01-10" } });
    await act(async () =>
      fireEvent.click(within(sheet).getByRole("button", { name: "Schedule post" })),
    );
    await wait(50);
    // While the request runs the owner focuses the title: the pending return must not steal it back.
    const title = screen.getByRole("textbox", { name: /title/i });
    act(() => title.focus());
    await act(async () => release());
    await wait(50);
    expect(document.activeElement).toBe(title);
  });

  it("[BLG-052] a blocked Publish opens the settings sheet and focuses Excerpt there", async () => {
    setup({
      post: post({ editing: { ...post().editing, body: words("Some words") }, wordCount: 2 }),
    });
    fireEvent.click(within(bar()).getByRole("button", { name: "Publish" }));
    await wait(100);
    const sheet = await screen.findByRole("dialog", { name: "Post settings" });
    expect(document.activeElement).toBe(within(sheet).getByRole("textbox", { name: /Excerpt/ }));
    expect(screen.getByText("Fix 1 thing before publishing")).toBeInTheDocument();
    expect(writes()).toHaveLength(0);
  });

  it("[BLG-052] ?focus=meta-title opens the settings sheet on Meta title", async () => {
    setup({ focus: "meta-title" });
    await wait(100);
    const sheet = await screen.findByRole("dialog", { name: "Post settings" });
    expect(document.activeElement).toBe(within(sheet).getByRole("textbox", { name: /Meta title/ }));
  });

  it("[BLG-053] autosave runs on mobile: the status line reads Saving then Saved and the leave guard clears", async () => {
    let release: () => void = () => {};
    answer = (call) =>
      call.method === "PUT"
        ? new Promise((resolve) => {
            release = () => resolve(savedAnswer(call));
          })
        : json(200, { tags: [] });
    setup();
    fireEvent.change(screen.getByRole("textbox", { name: "Post title" }), {
      target: { value: "Zustand vs Redux, again" },
    });
    expect(statusText()).toBe("Unsaved changes");
    expect(useUnsavedChanges.getState().forms.blog?.dirtyCount).toBeGreaterThan(0);
    await wait(2100);
    expect(statusText()).toBe("Saving…");
    await act(async () => release());
    await wait(10);
    expect(statusText()).toMatch(/^Draft saved · /);
    expect(useUnsavedChanges.getState().forms.blog?.dirtyCount ?? 0).toBe(0);
  });

  it("[BLG-053] a 409 stops autosave on mobile: the conflict alert shows, Publish and Schedule are disabled", async () => {
    answer = (call) =>
      call.method === "PUT"
        ? json(409, { error: { code: "version_conflict", message: "Stale" } })
        : json(200, { tags: [] });
    setup({ post: ready() });
    fireEvent.change(screen.getByRole("textbox", { name: "Post title" }), {
      target: { value: "Changed" },
    });
    await wait(2100);
    await wait(10);
    expect(screen.getByRole("button", { name: "Reload" })).toBeInTheDocument();
    expect(within(bar()).getByRole("button", { name: "Publish" })).toBeDisabled();
    expect(within(bar()).getByRole("button", { name: "Schedule" })).toBeDisabled();
    expect(screen.getByRole("textbox", { name: "Post title" })).toHaveValue("Changed");
  });

  it("[BLG-053] offline: the status line says so and Publish is disabled", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    setup({ post: ready() });
    act(() => {
      window.dispatchEvent(new Event("offline"));
    });
    fireEvent.change(screen.getByRole("textbox", { name: "Post title" }), {
      target: { value: "Offline edit" },
    });
    await wait(2100);
    expect(statusText()).toBe("Unsaved changes · offline");
    expect(within(bar()).getByRole("button", { name: "Publish" })).toBeDisabled();
    expect(writes()).toHaveLength(0);
  });

  it("[BLG-085] the mobile editor and its settings sheet are axe clean", async () => {
    const { container } = setup({ post: ready() });
    expect(await axe(container)).toHaveNoViolations();
    fireEvent.click(screen.getByRole("button", { name: "Post settings" }));
    await screen.findByRole("dialog", { name: "Post settings" });
    expect(await axe(document.body)).toHaveNoViolations();
  });
});
