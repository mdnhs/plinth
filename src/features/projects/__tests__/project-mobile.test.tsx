import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { LeaveDialog, useMobileAppBar, useUnsavedChanges } from "@/features/admin-shell/client";
import type { ProjectSnapshotRow } from "@/server/db/schema";
import { Toaster, toast } from "@/shared/ui/toast";
import { TooltipProvider } from "@/shared/ui/tooltip";
import { ProjectEditor, type ProjectEditorProps } from "../components/admin/project-editor";
import { ProjectList } from "../components/admin/project-list";
import {
  emptyProjectEditable,
  type AdminProject,
  type AdminProjectList,
  type AdminProjectListItem,
} from "../schemas/project";

const refresh = vi.fn();
const push = vi.fn();
const replace = vi.fn();
const pathname = "/admin/projects/00000000-0000-4000-8000-000000000001";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh, push, replace }),
  usePathname: () => pathname,
}));
vi.mock("@/shared/ui/rich-text-editor", () => ({
  RichTextEditor: ({ label }: { label: string }) => <textarea aria-label={label} />,
}));

const now = new Date("2026-12-06T12:00:00Z");
const cover = (n: number) => `uploads/2026/00000000-0000-4000-8000-00000000000${n}-w1600.webp`;
const id = (n: number) => `00000000-0000-4000-8000-00000000010${n}`;

function editing(over: Partial<ProjectSnapshotRow>): ProjectSnapshotRow {
  return {
    ...emptyProjectEditable(),
    role: "Frontend Lead",
    year: 2025,
    summary: "A project.",
    ...over,
  };
}

function item(
  n: number,
  over: Partial<Omit<AdminProjectListItem, "editing">> & { editing: Partial<ProjectSnapshotRow> },
): AdminProjectListItem {
  const values = editing(over.editing);
  return {
    id: id(n),
    slug: values.slug,
    status: "published",
    position: n,
    hasDraft: false,
    version: n + 1,
    publishedAt: new Date("2026-12-04T12:00:00Z"),
    draftUpdatedAt: null,
    updatedAt: new Date("2026-12-04T12:00:00Z"),
    ...over,
    editing: values,
    published: over.published ?? {
      slug: values.slug,
      featured: values.featured,
      showOnHomepage: values.showOnHomepage,
      showCaseStudy: values.showCaseStudy,
    },
  };
}

/** The cards of Figma `109:5057`: the failing draft first, then the published projects. */
function figmaItems(): AdminProjectListItem[] {
  return [
    item(0, {
      status: "draft",
      publishedAt: null,
      editing: { slug: "mobile-app-new", name: "Mobile app (new)", summary: "" },
    }),
    item(1, {
      editing: {
        slug: "skyvoya",
        name: "Skyvoya",
        liveUrl: "https://skyvoya.app",
        coverKey: cover(1),
      },
    }),
    item(2, {
      hasDraft: true,
      editing: {
        slug: "tripwell",
        name: "Tripwell",
        liveUrl: "https://tripwell.travel",
        coverKey: cover(2),
      },
    }),
    item(3, {
      editing: {
        slug: "canvasly",
        name: "Canvasly",
        liveUrl: "https://canvasly.app",
        coverKey: cover(3),
        showCaseStudy: false,
      },
    }),
    item(4, {
      editing: {
        slug: "basketly",
        name: "Basketly",
        liveUrl: "https://cms.basketly.shop",
        coverKey: cover(4),
      },
    }),
  ];
}

function list(items = figmaItems()): AdminProjectList {
  return {
    items,
    orderVersion: 4,
    storagePublicBaseUrl: "https://media.example",
    storageConfigured: true,
  };
}

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function setupList(initial = list(), search = "") {
  const onUrlUpdate = vi.fn();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <NuqsTestingAdapter searchParams={search} onUrlUpdate={onUrlUpdate} hasMemory>
      <TooltipProvider>
        {children}
        <Toaster />
      </TooltipProvider>
    </NuqsTestingAdapter>
  );
  const view = render(<ProjectList initial={initial} now={now.toISOString()} />, { wrapper });
  return { ...view, onUrlUpdate, mobile: within(screen.getByTestId("project-mobile-list")) };
}

function skyvoya(over: Partial<ProjectSnapshotRow> = {}): ProjectSnapshotRow {
  return editing({
    slug: "skyvoya",
    name: "Skyvoya",
    liveUrl: "https://skyvoya.app",
    coverKey: cover(1),
    coverVariants: [{ key: cover(1), width: 1600, height: 1067 }],
    summary: "An airline booking website.",
    ...over,
  });
}

function project(over: Partial<AdminProject> = {}): AdminProject {
  return {
    id: id(1),
    status: "published",
    editing: skyvoya(),
    published: skyvoya(),
    hasDraft: false,
    version: 3,
    position: 1,
    publishedAt: new Date("2026-12-04T12:00:00Z"),
    draftUpdatedAt: null,
    updatedAt: new Date("2026-12-04T12:00:00Z"),
    storagePublicBaseUrl: "https://media.example",
    storageConfigured: true,
    ...over,
  };
}

function photo(n: number, caption: string) {
  const base = `uploads/2026/00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  return {
    id: `p${n}`,
    key: `${base}-w1600.webp`,
    variants: [{ key: `${base}-w480.webp`, width: 480, height: 320 }],
    width: 1600,
    height: 1067,
    caption,
  };
}

function setupEditor(props: Partial<ProjectEditorProps> = {}) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <TooltipProvider>
      {children}
      <LeaveDialog />
      <Toaster />
    </TooltipProvider>
  );
  const view = render(
    <ProjectEditor
      project={project()}
      siteHost="alexrivera.dev"
      ownerName="Alex Rivera"
      stackPool={[]}
      categories={["Client project"]}
      featuredOthers={0}
      now={now.toISOString()}
      {...props}
    />,
    { wrapper },
  );
  return { ...view, mobile: within(screen.getByTestId("project-mobile-editor")) };
}

let fetchSpy: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  refresh.mockClear();
  push.mockClear();
  replace.mockClear();
  useUnsavedChanges.getState().reset();
  act(() => toast.dismissAll());
  fetchSpy = vi.spyOn(globalThis, "fetch");
});
afterEach(() => {
  fetchSpy.mockRestore();
  vi.useRealTimers();
});

const cards = (mobile: ReturnType<typeof setupList>["mobile"]) =>
  mobile.getAllByTestId("project-mobile-card");

describe("Mobile Projects list (109:5057)", () => {
  it("[PRJ-050] shows the filter with counts and one card per project: thumbnail, name, host or warning, status, ⋯", () => {
    const { mobile } = setupList();
    const filter = mobile.getByRole("radiogroup", { name: "Filter projects" });
    expect(
      within(filter)
        .getAllByRole("radio")
        .map((r) => r.textContent),
    ).toEqual(["All · 5", "Published · 4", "Drafts · 1"]);
    const all = cards(mobile);
    expect(all).toHaveLength(5);
    const [draft, sky] = [all[0]!, all[1]!];
    expect(within(sky).getByRole("link", { name: "Skyvoya" })).toHaveAttribute(
      "href",
      `/admin/projects/${id(1)}`,
    );
    expect(within(sky).getByText("skyvoya.app")).toHaveClass("text-mono-small");
    expect(within(sky).getByText("Published")).toBeInTheDocument();
    expect(sky.querySelector("img")).toHaveAttribute(
      "src",
      expect.stringContaining("media.example"),
    );
    expect(
      within(sky).getByRole("button", { name: "More actions for Skyvoya" }),
    ).toBeInTheDocument();
    // The failing draft (109:5113): the warning line in place of the host, the destructive border.
    expect(within(draft).getByText("Missing cover image and description")).toHaveClass(
      "text-destructive",
    );
    expect(draft).toHaveAttribute("data-warning", "true");
    expect(draft.className).toContain("data-[warning]:border-destructive-border");
    expect(within(draft).getByText("Draft")).toBeInTheDocument();
    expect(draft.querySelector('[data-slot="project-mobile-thumb"][data-empty]')).not.toBeNull();
    expect(mobile.getByText("Long-press a card to reorder")).toBeInTheDocument();
  });

  it("[PRJ-050] there are no checkboxes or bulk actions on mobile", () => {
    const { mobile } = setupList();
    expect(mobile.queryAllByRole("checkbox")).toHaveLength(0);
    expect(mobile.queryByRole("region", { name: "Bulk actions" })).toBeNull();
  });

  it("[PRJ-050] the filter is kept in the URL and filters the cards", async () => {
    const { mobile, onUrlUpdate } = setupList();
    fireEvent.click(mobile.getByRole("radio", { name: "Drafts · 1" }));
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled());
    expect(onUrlUpdate.mock.calls.at(-1)![0].queryString).toBe("?tab=drafts");
    expect(cards(mobile)).toHaveLength(1);
  });

  it("[PRJ-050] Space on a card's reorder handle picks it up, ↓ moves it and Space saves the order", async () => {
    fetchSpy.mockResolvedValue(json(200, { orderVersion: 5 }));
    const { mobile } = setupList();
    const handle = mobile.getByRole("button", { name: "Reorder Skyvoya" });
    fireEvent.keyDown(handle, { key: " " });
    fireEvent.keyDown(handle, { key: "ArrowDown" });
    expect(mobile.getByText(/Skyvoya, position 3 of 5/)).toBeInTheDocument();
    fireEvent.keyDown(handle, { key: " " });
    await waitFor(() => expect(fetchSpy).toHaveBeenCalled());
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(String(url)).toBe("/api/admin/projects/order");
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({
      ids: [id(0), id(2), id(1), id(3), id(4)],
      version: 4,
    });
    expect(cards(mobile)[2]).toHaveTextContent("Skyvoya");
  });

  it("[PRJ-050] a long press lifts the card for dragging; a short press does not", () => {
    vi.useFakeTimers();
    const { mobile } = setupList();
    const card = cards(mobile)[1]!;
    fireEvent.pointerDown(card, { pointerType: "touch", clientX: 50, clientY: 50 });
    act(() => vi.advanceTimersByTime(200));
    fireEvent.pointerUp(window);
    expect(card).not.toHaveAttribute("data-moving");
    fireEvent.pointerDown(card, { pointerType: "touch", clientX: 50, clientY: 50 });
    act(() => vi.advanceTimersByTime(600));
    expect(card).toHaveAttribute("data-moving");
    fireEvent.pointerUp(window);
    expect(card).not.toHaveAttribute("data-moving");
    act(() => vi.advanceTimersByTime(1));
  });

  it("[PRJ-050] a press on ⋯ never lifts the card", () => {
    vi.useFakeTimers();
    const { mobile } = setupList();
    const card = cards(mobile)[1]!;
    fireEvent.pointerDown(within(card).getByRole("button", { name: /More actions/ }), {
      pointerType: "touch",
      clientX: 50,
      clientY: 50,
    });
    act(() => vi.advanceTimersByTime(600));
    expect(card).not.toHaveAttribute("data-moving");
    fireEvent.pointerUp(window);
  });

  it("[PRJ-050] reorder is off while a filter is active, and the long-press hint is not shown", () => {
    const { mobile } = setupList(list(), "?tab=published");
    for (const handle of mobile.getAllByRole("button", { name: /^Reorder / })) {
      expect(handle).toBeDisabled();
    }
    expect(mobile.queryByText("Long-press a card to reorder")).toBeNull();
  });

  it("[PRJ-050] a desktop ?q= is ignored on mobile (no search field there): every card shows and reorder stays on", () => {
    const { mobile } = setupList(list(), "?q=tripwell");
    expect(cards(mobile)).toHaveLength(5);
    for (const handle of mobile.getAllByRole("button", { name: /^Reorder / })) {
      expect(handle).toBeEnabled();
    }
  });

  it("[PRJ-050] an empty tab shows its empty state in a card", () => {
    const { mobile } = setupList(list(figmaItems().slice(1)), "?tab=drafts");
    expect(mobile.queryAllByTestId("project-mobile-card")).toHaveLength(0);
    expect(mobile.getByText("No drafts")).toBeInTheDocument();
  });
});

describe("Mobile actions sheet (OD-144, the 108:5227 look)", () => {
  const open = (mobile: ReturnType<typeof setupList>["mobile"], name: string) => {
    fireEvent.click(mobile.getByRole("button", { name: `More actions for ${name}` }));
    return screen.getByRole("dialog", { name });
  };

  it("[PRJ-051] ⋯ opens a sheet titled with the name and Host · Status, with the row-menu actions", () => {
    const { mobile } = setupList();
    const sheet = open(mobile, "Skyvoya");
    expect(within(sheet).getByText("skyvoya.app · Published")).toBeInTheDocument();
    const actions = [
      ...within(sheet).getAllByRole("link"),
      ...within(sheet).getAllByRole("button"),
    ].map((el) => el.textContent?.trim());
    expect(actions.sort()).toEqual([
      "Delete",
      "Duplicate",
      "Edit",
      "Move to drafts",
      "View on site",
    ]);
    expect(within(sheet).getByRole("link", { name: "Edit" })).toHaveAttribute(
      "href",
      `/admin/projects/${id(1)}`,
    );
    expect(within(sheet).getByRole("button", { name: "View on site" })).toBeEnabled();
    expect(within(sheet).getByRole("separator")).toBeInTheDocument();
  });

  it("[PRJ-051] View on site opens the live case study in a new tab", () => {
    const openSpy = vi.spyOn(window, "open").mockReturnValue(null);
    const { mobile } = setupList();
    const sheet = open(mobile, "Skyvoya");
    fireEvent.click(within(sheet).getByRole("button", { name: "View on site" }));
    expect(openSpy).toHaveBeenCalledWith("/projects/skyvoya", "_blank", "noopener");
    openSpy.mockRestore();
  });

  it("[PRJ-051] a draft hides Move to drafts and disables View on site; the subtitle is the status alone without a host", () => {
    const { mobile } = setupList();
    const sheet = open(mobile, "Mobile app (new)");
    expect(within(sheet).getByText("Draft")).toBeInTheDocument();
    expect(within(sheet).queryByRole("button", { name: "Move to drafts" })).toBeNull();
    expect(within(sheet).getByRole("button", { name: "View on site" })).toBeDisabled();
  });

  it("[PRJ-051] View on site is disabled when the case study is off", () => {
    const { mobile } = setupList();
    const sheet = open(mobile, "Canvasly");
    expect(within(sheet).getByRole("button", { name: "View on site" })).toBeDisabled();
  });

  it("[PRJ-051] Discard draft is offered only for a published project with a saved draft", () => {
    const { mobile } = setupList();
    expect(
      within(open(mobile, "Tripwell")).getByRole("button", { name: "Discard draft" }),
    ).toBeEnabled();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(
      within(open(mobile, "Skyvoya")).queryByRole("button", { name: "Discard draft" }),
    ).toBeNull();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(
      within(open(mobile, "Mobile app (new)")).queryByRole("button", { name: "Discard draft" }),
    ).toBeNull();
  });

  it("[PRJ-051] Discard draft confirms, then discards with the version and reloads the list", async () => {
    fetchSpy.mockResolvedValueOnce(json(200, project())).mockResolvedValue(json(200, list()));
    const { mobile } = setupList();
    fireEvent.click(
      within(open(mobile, "Tripwell")).getByRole("button", { name: "Discard draft" }),
    );
    const confirm = await screen.findByRole("dialog", { name: "Discard the saved draft?" });
    expect(fetchSpy).not.toHaveBeenCalled();
    fireEvent.click(within(confirm).getByRole("button", { name: "Discard draft" }));
    await screen.findByText("Draft discarded");
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(String(url)).toBe(`/api/admin/projects/${id(2)}/discard`);
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({ version: 3 });
    expect(refresh).toHaveBeenCalled();
  });

  it("[PRJ-051] Duplicate runs the API with the success toast and reloads the list", async () => {
    fetchSpy.mockResolvedValueOnce(json(201, {})).mockResolvedValue(json(200, list()));
    const { mobile } = setupList();
    fireEvent.click(within(open(mobile, "Skyvoya")).getByRole("button", { name: "Duplicate" }));
    await screen.findByText("Project duplicated");
    expect(String(fetchSpy.mock.calls[0]![0])).toBe(`/api/admin/projects/${id(1)}/duplicate`);
    expect(refresh).toHaveBeenCalled();
  });

  it("[PRJ-051] Move to drafts sends the version and reloads the list", async () => {
    fetchSpy.mockResolvedValueOnce(json(200, {})).mockResolvedValue(json(200, list()));
    const { mobile } = setupList();
    fireEvent.click(
      within(open(mobile, "Skyvoya")).getByRole("button", { name: "Move to drafts" }),
    );
    await screen.findByText("Moved to drafts");
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(String(url)).toBe(`/api/admin/projects/${id(1)}/unpublish`);
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({ version: 2 });
  });

  it("[PRJ-051] Delete asks Delete this project? before deleting", async () => {
    fetchSpy.mockResolvedValueOnce(json(200, { ok: true })).mockResolvedValue(json(200, list()));
    const { mobile } = setupList();
    fireEvent.click(within(open(mobile, "Skyvoya")).getByRole("button", { name: "Delete" }));
    const confirm = await screen.findByRole("dialog", { name: "Delete this project?" });
    expect(fetchSpy).not.toHaveBeenCalled();
    fireEvent.click(within(confirm).getByRole("button", { name: "Delete" }));
    await screen.findByText("Project deleted");
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(String(url)).toBe(`/api/admin/projects/${id(1)}`);
    expect((init as RequestInit).method).toBe("DELETE");
  });
});

describe("Mobile Edit project (OD-144, the 109:4940 look)", () => {
  afterEach(() => useMobileAppBar.getState().clearTrailing());

  it("[PRJ-052] the status row reads Live for a published project and the desktop meta for a draft", () => {
    const { mobile, unmount } = setupEditor();
    const status = mobile.getByTestId("project-mobile-status");
    expect(status).toHaveTextContent("Published");
    expect(status).toHaveTextContent("Live · edits stay private until you publish");
    unmount();
    const draft = setupEditor({ project: project({ status: "draft", publishedAt: null }) });
    expect(draft.mobile.getByTestId("project-mobile-status")).toHaveTextContent(
      "Draft · never published",
    );
  });

  it("[PRJ-052] BASICS has the name, role, year, live site and the cover row", () => {
    const { mobile } = setupEditor();
    expect(mobile.getByText("Basics")).toBeInTheDocument();
    const basics = within(mobile.getByTestId("project-mobile-basics"));
    expect(basics.getByLabelText("Project name")).toHaveValue("Skyvoya");
    expect(basics.getByLabelText("Your role")).toHaveValue("Frontend Lead");
    expect(basics.getByLabelText("Year")).toHaveValue("2025");
    expect(basics.getByLabelText("Live site")).toHaveValue("https://skyvoya.app");
    expect(basics.getByTestId("project-cover-row")).toBeInTheDocument();
    expect(basics.getByRole("button", { name: /Replace/ })).toBeEnabled();
  });

  it("[PRJ-052] the mobile fields share the desktop editor's state", () => {
    const { mobile } = setupEditor();
    const name = within(mobile.getByTestId("project-mobile-basics")).getByLabelText("Project name");
    fireEvent.change(name, { target: { value: "Skyvoya 2" } });
    expect(
      within(screen.getByTestId("project-basics-card")).getByLabelText("Project name"),
    ).toHaveValue("Skyvoya 2");
  });

  it("[PRJ-052] SUMMARY counts to 180 with the 2-line helper", () => {
    const { mobile } = setupEditor();
    const summary = within(mobile.getByTestId("project-mobile-summary"));
    expect(summary.getByLabelText("Shown on the card")).toHaveValue("An airline booking website.");
    expect(summary.getByText("27 / 180")).toBeInTheDocument();
    expect(summary.getByText("Keep it to 2 lines.")).toBeInTheDocument();
    fireEvent.change(summary.getByLabelText("Shown on the card"), { target: { value: "Short." } });
    expect(summary.getByText("6 / 180")).toBeInTheDocument();
  });

  it("[PRJ-052] the remaining desktop cards follow below; the drawn fields are left out of them below lg", () => {
    setupEditor();
    expect(screen.getByTestId("project-content-card")).toBeInTheDocument();
    expect(screen.getByTestId("project-sharing-card")).toBeInTheDocument();
    expect(screen.getByTestId("project-visibility-card")).toBeInTheDocument();
    // Desktop-only wrappers (CSS hides them below lg): the mobile cards own these fields there.
    for (const testId of ["project-desktop-name-role", "project-desktop-cover"]) {
      expect(screen.getByTestId(testId)).toHaveClass("hidden");
    }
    expect(screen.getByTestId("project-gallery-card").parentElement).toHaveClass("hidden");
  });

  it("[PRJ-052] the action bar shows the dirty count, saves the draft and Discard resets", async () => {
    fetchSpy.mockResolvedValue(json(200, project({ version: 4, hasDraft: true })));
    const { mobile } = setupEditor();
    const bar = mobile.getByTestId("project-mobile-action-bar");
    const name = () =>
      within(mobile.getByTestId("project-mobile-basics")).getByLabelText("Project name");
    expect(within(bar).getByRole("button", { name: "Save draft" })).toBeDisabled();
    fireEvent.change(name(), { target: { value: "Skyvoya 2" } });
    expect(bar).toHaveTextContent("Unsaved changes · 1 field");
    fireEvent.click(within(bar).getByRole("button", { name: "Discard" }));
    expect(name()).toHaveValue("Skyvoya");
    fireEvent.change(name(), { target: { value: "Skyvoya 2" } });
    fireEvent.click(within(bar).getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(fetchSpy).toHaveBeenCalled());
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(String(url)).toBe(`/api/admin/projects/${id(1)}/draft`);
    expect(JSON.parse(String((init as RequestInit).body)).project.name).toBe("Skyvoya 2");
  });

  it("[PRJ-052] the app bar eye opens a live project and is disabled for a draft or a case study that is off", () => {
    const first = setupEditor();
    expect(useMobileAppBar.getState()).toMatchObject({
      path: pathname,
      trailing: { href: "/projects/skyvoya", external: true, disabled: false },
    });
    first.unmount();
    expect(useMobileAppBar.getState().trailing).toBeNull();
    const draft = setupEditor({ project: project({ status: "draft", publishedAt: null }) });
    expect(useMobileAppBar.getState()).toMatchObject({
      path: pathname,
      trailing: { disabled: true },
    });
    draft.unmount();
    setupEditor({ project: project({ published: skyvoya({ showCaseStudy: false }) }) });
    expect(useMobileAppBar.getState()).toMatchObject({
      path: pathname,
      trailing: { disabled: true },
    });
  });

  it("[PRJ-052] the gallery is the mobile gallery: GALLERY · N / 20, Add photos and one button per photo", () => {
    const { mobile } = setupEditor({
      project: project({ editing: skyvoya({ gallery: [photo(1, "Search"), photo(2, "")] }) }),
    });
    const gallery = mobile.getByTestId("project-mobile-gallery");
    expect(mobile.getByText("Gallery · 2 / 20")).toBeInTheDocument();
    expect(within(gallery).getByLabelText("Add photos")).toHaveAttribute("accept", "image/*");
    const tiles = within(gallery).getAllByTestId("gallery-item");
    expect(tiles).toHaveLength(2);
    for (const tile of tiles) expect(within(tile).getAllByRole("button")).toHaveLength(1);
  });

  it("[PRJ-052] a publish blocked for a missing cover marks the mobile cover's Replace invalid", async () => {
    const { mobile } = setupEditor({
      project: project({ editing: skyvoya({ coverKey: null, coverVariants: [] }) }),
    });
    fireEvent.click(
      within(mobile.getByTestId("project-mobile-action-bar")).getByRole("button", {
        name: "Publish",
      }),
    );
    expect(await screen.findByText("Fix 1 field before publishing")).toBeInTheDocument();
    expect(
      within(mobile.getByTestId("project-mobile-basics")).getByRole("button", { name: /Replace/ }),
    ).toHaveAttribute("aria-invalid", "true");
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("Accessibility", () => {
  it("[PRJ-085] the mobile list, the open sheet and the mobile editor have no axe violations", async () => {
    const listView = setupList();
    expect(await axe(listView.container)).toHaveNoViolations();
    fireEvent.click(listView.mobile.getByRole("button", { name: "More actions for Skyvoya" }));
    expect(await axe(document.body)).toHaveNoViolations();
    listView.unmount();
    const editor = setupEditor({
      project: project({ editing: skyvoya({ gallery: [photo(1, "Search")] }) }),
    });
    expect(await axe(editor.container)).toHaveNoViolations();
  });

  it("[PRJ-085] mobile handles are buttons named Reorder <Name> and ⋯ is named for its project", () => {
    const { mobile } = setupList();
    expect(mobile.getByRole("button", { name: "Reorder Mobile app (new)" })).toBeInTheDocument();
    expect(mobile.getByRole("button", { name: "More actions for Tripwell" })).toBeInTheDocument();
  });
});
