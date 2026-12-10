import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { LeaveDialog, useUnsavedChanges } from "@/features/admin-shell/client";
import { Toaster, toast } from "@/shared/ui/toast";
import { TooltipProvider } from "@/shared/ui/tooltip";
import { PostEditor, type PostEditorProps } from "../components/admin/post-editor";
import { emptyPostSnapshot, type AdminPost } from "../schemas/post";

const refresh = vi.fn();
const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh, push, replace: vi.fn() }),
  usePathname: () => "/admin/blog/x",
}));
// The Tiptap canvas is covered by the RTE and BLG-038 canvas tests; a textarea stands in for it. `mounts` counts
// how often the editor is created (a new editor has an empty undo history).
const mounts = vi.hoisted(() => ({ count: 0 }));
vi.mock("@/shared/ui/rich-text-editor", async () => {
  const { useEffect } = await import("react");
  return {
    RichTextEditor: ({ label, onChange }: { label: string; onChange: (doc: unknown) => void }) => {
      useEffect(() => {
        mounts.count += 1;
      }, []);
      return (
        <textarea
          aria-label={label}
          onChange={(e) =>
            onChange({
              type: "doc",
              content: [{ type: "paragraph", content: [{ type: "text", text: e.target.value }] }],
            })
          }
        />
      );
    },
  };
});

const ID = "00000000-0000-4000-8000-000000000001";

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

describe("PostEditor", () => {
  let calls: Call[];
  let answer: (call: Call) => Response | Promise<Response>;
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    refresh.mockClear();
    push.mockClear();
    useUnsavedChanges.getState().reset();
    act(() => toast.dismissAll());
    window.history.replaceState(null, "", "/admin/blog/new");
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
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  const writes = () => calls.filter((c) => c.method !== "GET");
  const typeTitle = (text: string) =>
    fireEvent.change(screen.getByRole("textbox", { name: "Post title" }), {
      target: { value: text },
    });
  const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

  it("[BLG-003] a new post is created by the first autosave, which sends the browser zone and replaces the URL", async () => {
    let version = 1;
    answer = (call) => {
      if (call.method === "POST" && call.url === "/api/admin/blog") {
        return json(201, { post: post({ editing: emptyPostSnapshot("untitled"), version: 1 }) });
      }
      if (call.method === "PUT") {
        version += 1;
        const sent = (call.body as { post: AdminPost["editing"] }).post;
        return json(200, { post: post({ editing: sent, version }) });
      }
      return json(200, { tags: [] });
    };
    setup({ post: null, zone: null });
    await wait(5000);
    expect(writes()).toHaveLength(0);
    typeTitle("Hello world");
    await wait(2100);
    expect(writes().map((c) => `${c.method} ${c.url}`)).toEqual([
      "POST /api/admin/blog",
      `PUT /api/admin/blog/${ID}/draft`,
    ]);
    const put = writes()[1]!.body as { version: number; timeZone?: string; post: { slug: string } };
    expect(put.version).toBe(1);
    expect(typeof put.timeZone).toBe("string");
    expect(put.post.slug).toBe("hello-world");
    expect(window.location.pathname).toBe(`/admin/blog/${ID}`);
    // Later saves carry the version the last answer returned, and no zone.
    typeTitle("Hello world again");
    await wait(2100);
    const second = writes()[2]!.body as { version: number; timeZone?: string };
    expect(second.version).toBe(2);
    expect(second.timeZone).toBeUndefined();
  });

  it("[BLG-041] a 413 shows the too-large message, keeps the text and never retries by itself", async () => {
    answer = (call) =>
      call.method === "PUT"
        ? json(413, { error: { code: "payload_too_large", message: "Too large" } })
        : json(200, { tags: [] });
    setup();
    typeTitle("A very long post");
    await wait(2100);
    expect(await screen.findByText(/This post is too large to save\./)).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Post title" })).toHaveValue("A very long post");
    typeTitle("A very long post, longer");
    await wait(30_000);
    expect(writes()).toHaveLength(1);
    // Try again sends one save.
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await wait(100);
    expect(writes()).toHaveLength(2);
  });

  it("[BLG-041] a 409 stops autosave, keeps the text and Reload loads the latest", async () => {
    answer = (call) => {
      if (call.method === "PUT") {
        return json(409, { error: { code: "version_conflict", message: "Stale" } });
      }
      if (call.url === `/api/admin/blog/${ID}`) {
        return json(200, {
          post: post({ editing: { ...post().editing, title: "From the other tab" }, version: 5 }),
        });
      }
      return json(200, { tags: [] });
    };
    setup();
    typeTitle("Mine");
    await wait(2100);
    expect(
      await screen.findByText("This post changed in another tab. Reload to see the latest."),
    ).toBeInTheDocument();
    typeTitle("Mine, still typing");
    await wait(10_000);
    expect(writes()).toHaveLength(1);
    expect(screen.getByRole("textbox", { name: "Post title" })).toHaveValue("Mine, still typing");
    fireEvent.click(screen.getByRole("button", { name: "Reload" }));
    // Local edits differ from the saved post: Reload asks first.
    const confirm = await screen.findByRole("dialog", { name: "Reload the latest version?" });
    fireEvent.click(within(confirm).getByRole("button", { name: "Reload" }));
    await wait(50);
    expect(screen.getByRole("textbox", { name: "Post title" })).toHaveValue("From the other tab");
    expect(screen.queryByText(/changed in another tab/)).not.toBeInTheDocument();
  });

  it("[BLG-041] a background 409 never takes focus from the owner's typing; the alert is announced", async () => {
    answer = (call) =>
      call.method === "PUT"
        ? json(409, { error: { code: "version_conflict", message: "Stale" } })
        : json(200, { tags: [] });
    setup();
    const titleBox = screen.getByRole("textbox", { name: "Post title" });
    titleBox.focus();
    typeTitle("Typing along");
    await wait(2100);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("This post changed in another tab.");
    expect(document.activeElement).toBe(titleBox);
    // Space and Enter keep going into the field, never into Reload.
    fireEvent.keyDown(document.activeElement!, { key: " " });
    expect(screen.queryByRole("dialog", { name: "Reload the latest version?" })).toBeNull();
    typeTitle("Typing along, more");
    expect(titleBox).toHaveValue("Typing along, more");
  });

  it("[BLG-042] text typed while Publish is in flight is kept and saved after it", async () => {
    let release: (() => void) | undefined;
    let version = 2;
    answer = (call) => {
      if (call.method === "PUT") {
        version += 1;
        const sent = (call.body as { post: AdminPost["editing"] }).post;
        return json(200, { post: post({ editing: sent, version }) });
      }
      return json(200, { tags: [] });
    };
    const publishBody = post({
      editing: {
        ...post().editing,
        excerpt: "An excerpt",
        body: {
          type: "doc",
          content: [{ type: "paragraph", content: [{ type: "text", text: "Some words" }] }],
        },
      },
      wordCount: 2,
    });
    setup({ post: publishBody });
    const original = answer;
    answer = (call) => {
      if (call.url.endsWith("/publish")) {
        return new Promise<Response>((resolve) => {
          release = () =>
            resolve(
              json(200, {
                post: post({
                  ...publishBody,
                  status: "published",
                  hasDraft: false,
                  version: version + 1,
                  firstPublishedAt: new Date(),
                }),
              }),
            );
        }) as unknown as Response;
      }
      return original(call);
    };
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    await wait(50);
    expect(release).toBeDefined();
    typeTitle("Typed during the publish");
    release!();
    await wait(50);
    expect(screen.getByRole("textbox", { name: "Post title" })).toHaveValue(
      "Typed during the publish",
    );
    // Autosave is re-armed for it: the next save sends it with the published version.
    await wait(2100);
    const last = writes().at(-1)!;
    expect(last.method).toBe("PUT");
    expect((last.body as { post: { title: string } }).post.title).toBe("Typed during the publish");
  });

  it("[BLG-046] a 409 from the editor's ⋯ shows the conflict alert and keeps the text (no reload)", async () => {
    answer = (call) => {
      if (call.url.endsWith("/duplicate")) {
        return json(409, { error: { code: "version_conflict", message: "Stale" } });
      }
      if (call.method === "PUT") {
        const sent = (call.body as { post: AdminPost["editing"] }).post;
        return json(200, { post: post({ editing: sent, version: 3 }) });
      }
      return json(200, { tags: [] });
    };
    setup();
    typeTitle("My unsaved title");
    fireEvent.pointerDown(screen.getByRole("button", { name: /More actions for/ }), {
      button: 0,
      ctrlKey: false,
    });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Duplicate" }));
    await wait(2500);
    expect(
      await screen.findByText("This post changed in another tab. Reload to see the latest."),
    ).toBeInTheDocument();
    expect(calls.some((c) => c.method === "GET" && c.url === `/api/admin/blog/${ID}`)).toBe(false);
    expect(screen.getByRole("textbox", { name: "Post title" })).toHaveValue("My unsaved title");
    // The flush before the action saved the typed title first, and the action used the version it returned.
    expect(calls.find((c) => c.method === "PUT")).toBeDefined();
    expect(calls.find((c) => c.url.endsWith("/duplicate"))?.body).toEqual({ version: 3 });
  });

  it("[BLG-042] a blocked Publish focuses the first failing field and names how many things to fix", async () => {
    setup({
      post: post({
        editing: {
          ...post().editing,
          body: {
            type: "doc",
            content: [{ type: "paragraph", content: [{ type: "text", text: "Some words" }] }],
          },
        },
        wordCount: 2,
      }),
    });
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    await wait(50);
    expect(screen.getByText("Fix 1 thing before publishing")).toBeInTheDocument();
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: /Excerpt/ }));
    expect(writes()).toHaveLength(0);
  });

  it("[BLG-079] ?focus=meta-title focuses the Meta title field", async () => {
    setup({ focus: "meta-title" });
    await wait(10);
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: /Meta title/ }));
  });

  it("[BLG-039] pinning when another post is pinned shows the helper", async () => {
    setup({ post: post({ pinnedOther: { id: "other", title: "Building a design system" } }) });
    fireEvent.click(screen.getByRole("switch", { name: "Pin to top of Blog" }));
    expect(
      screen.getByText(
        "Replaces “Building a design system” as the pinned post when you publish or schedule.",
      ),
    ).toBeInTheDocument();
  });

  it("[BLG-085] the editor is axe clean and its fields are labelled", async () => {
    vi.useRealTimers();
    const { container } = setup();
    expect(screen.getByRole("textbox", { name: "Post title" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Post body" })).toBeInTheDocument();
    expect(screen.getByRole("status", { hidden: false })).toBeTruthy();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("[BLG-085] Publish is described by the Before publishing list", () => {
    setup();
    expect(screen.getByRole("button", { name: "Publish" })).toHaveAccessibleDescription(
      /Before publishing.*Title.*Excerpt/,
    );
  });

  /** A published post with a saved draft (Discard draft is offered). */
  const livePost = (over: Partial<AdminPost> = {}) =>
    post({
      status: "published",
      hasDraft: true,
      firstPublishedAt: new Date("2026-11-01T00:00:00Z"),
      published: { ...post().editing, title: "The live title" },
      editing: { ...post().editing, title: "The draft title" },
      ...over,
    });
  const discarded = () =>
    post({
      status: "published",
      hasDraft: false,
      version: 9,
      firstPublishedAt: new Date("2026-11-01T00:00:00Z"),
      published: { ...post().editing, title: "The live title" },
      editing: { ...post().editing, title: "The live title" },
    });
  const openMenuItem = async (name: string) => {
    fireEvent.pointerDown(screen.getByRole("button", { name: /More actions for/ }), {
      button: 0,
      ctrlKey: false,
    });
    fireEvent.click(await screen.findByRole("menuitem", { name }));
  };

  it("[BLG-046] Discard draft works while the too-large alert is shown, without a save first", async () => {
    answer = (call) => {
      if (call.method === "PUT") {
        return json(413, { error: { code: "payload_too_large", message: "Too large" } });
      }
      if (call.url.endsWith("/discard")) return json(200, { post: discarded() });
      return json(200, { tags: [] });
    };
    setup({ post: livePost() });
    typeTitle("A huge rewrite");
    await wait(2100);
    expect(await screen.findByText(/This post is too large to save\./)).toBeInTheDocument();
    await openMenuItem("Discard draft");
    fireEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: /Discard/ }),
    );
    await wait(50);
    const discard = calls.find((c) => c.url.endsWith("/discard"));
    expect(discard?.body).toEqual({ version: 2 });
    expect(screen.getByRole("textbox", { name: "Post title" })).toHaveValue("The live title");
    expect(screen.queryByText(/too large to save/)).toBeNull();
  });

  it("[BLG-046] Delete works while a field is invalid, without a save first", async () => {
    answer = (call) =>
      call.method === "DELETE" ? json(200, { ok: true }) : json(200, { tags: [] });
    setup();
    fireEvent.change(screen.getByRole("textbox", { name: /Excerpt/ }), {
      target: { value: "x".repeat(161) },
    });
    await wait(2100);
    expect(calls.some((c) => c.method === "PUT")).toBe(false);
    await openMenuItem("Delete");
    fireEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete" }),
    );
    await wait(50);
    expect(calls.find((c) => c.method === "DELETE")?.body).toEqual({ version: 2 });
    expect(push).toHaveBeenCalledWith("/admin/blog");
  });

  it("[BLG-046] a ⋯ action that needs a save first says why when it cannot save", async () => {
    answer = (call) =>
      call.method === "PUT"
        ? json(413, { error: { code: "payload_too_large", message: "Too large" } })
        : json(200, { tags: [] });
    setup();
    typeTitle("Too long to save");
    await wait(2100);
    await openMenuItem("Duplicate");
    await wait(50);
    expect(calls.some((c) => c.url.endsWith("/duplicate"))).toBe(false);
    expect(
      await screen.findByText("Not done: this post is too large to save. Shorten it first."),
    ).toBeInTheDocument();
  });

  it("[BLG-046] Discard takes the server's post for every field; text typed meanwhile is not saved again", async () => {
    let release: (() => void) | undefined;
    answer = (call) => {
      if (call.url.endsWith("/discard")) {
        return new Promise<Response>((resolve) => {
          release = () => resolve(json(200, { post: discarded() }));
        });
      }
      return json(200, { tags: [] });
    };
    setup({ post: livePost() });
    const before = mounts.count;
    await openMenuItem("Discard draft");
    fireEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: /Discard/ }),
    );
    await wait(20);
    expect(release).toBeDefined();
    fireEvent.change(screen.getByRole("textbox", { name: "Post body" }), {
      target: { value: "typed during the discard" },
    });
    typeTitle("Typed during the discard");
    release!();
    await wait(50);
    expect(screen.getByRole("textbox", { name: "Post title" })).toHaveValue("The live title");
    await wait(5000);
    expect(calls.some((c) => c.method === "PUT")).toBe(false);
    // A new body editor: its undo history cannot bring back an image the discard removed.
    expect(mounts.count).toBeGreaterThan(before);
  });
});
