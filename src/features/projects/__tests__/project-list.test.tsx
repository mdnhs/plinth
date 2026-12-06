import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import type { ProjectSnapshotRow } from "@/server/db/schema";
import { Toaster, toast } from "@/shared/ui/toast";
import { TooltipProvider } from "@/shared/ui/tooltip";
import { ProjectList } from "../components/admin/project-list";
import {
  emptyProjectEditable,
  type AdminProjectList,
  type AdminProjectListItem,
} from "../schemas/project";

const refresh = vi.fn();
const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh, push, replace: vi.fn() }),
}));
// The mobile list (lg:hidden in the browser) is covered by project-mobile.test.tsx; jsdom applies no CSS.
vi.mock("../components/admin/mobile-project-list", () => ({ MobileProjectList: () => null }));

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

/** The five rows of Figma `94:1950`. */
function figmaItems(): AdminProjectListItem[] {
  return [
    item(0, {
      editing: {
        slug: "skyvoya",
        name: "Skyvoya",
        liveUrl: "https://skyvoya.app",
        coverKey: cover(1),
        stack: ["Next.js", "Tailwind CSS", "TypeScript"],
      },
    }),
    item(1, {
      editing: {
        slug: "tripwell",
        name: "Tripwell",
        liveUrl: "https://tripwell.travel",
        coverKey: cover(2),
        stack: ["Next.js", "Zustand", "Leaflet"],
      },
    }),
    item(2, {
      editing: {
        slug: "canvasly",
        name: "Canvasly",
        liveUrl: "https://canvasly.app",
        coverKey: cover(3),
        stack: ["Next.js", "Konva", "Zod"],
        showCaseStudy: false,
      },
    }),
    item(3, {
      hasDraft: true,
      editing: {
        slug: "basketly",
        name: "Basketly",
        liveUrl: "https://cms.basketly.shop",
        coverKey: cover(4),
        stack: ["Dashboards", "Components", "Charts"],
      },
    }),
    item(4, {
      status: "draft",
      publishedAt: null,
      editing: { slug: "mobile-app-new", name: "Mobile app (new)", summary: "", role: "Lead" },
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

function setup(initial = list(), search = "") {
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
  return { ...view, onUrlUpdate };
}

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const rows = () => screen.getAllByRole("row").slice(1);
const rowOf = (name: string) => rows().find((r) => within(r).queryByText(name, { exact: true }))!;

describe("ProjectList (/admin/projects)", () => {
  let fetchSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    refresh.mockClear();
    push.mockClear();
    act(() => toast.dismissAll());
    fetchSpy = vi.spyOn(globalThis, "fetch");
  });
  afterEach(() => fetchSpy.mockRestore());

  it("[PRJ-030] renders the header, tabs with counts, search, view toggle, table head and one row per project", () => {
    setup();
    expect(screen.getByRole("heading", { level: 1, name: "Projects" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Reorder/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Add project/ })).toHaveAttribute(
      "href",
      "/admin/projects/new",
    );
    const tabs = screen.getByRole("tablist");
    expect(within(tabs).getByRole("tab", { name: /All/ })).toHaveTextContent("All5");
    expect(within(tabs).getByRole("tab", { name: /Published/ })).toHaveTextContent("Published4");
    expect(within(tabs).getByRole("tab", { name: /Drafts/ })).toHaveTextContent("Drafts1");
    expect(screen.getByRole("searchbox", { name: "Search projects or tags…" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "List view" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent?.trim())).toEqual([
      "Select all projects",
      "Project",
      "Tags",
      "Status",
      "Updated",
      "Actions",
    ]);
    expect(rows()).toHaveLength(5);
    const sky = rowOf("Skyvoya");
    expect(sky).toHaveTextContent("On homepage");
    expect(sky).toHaveTextContent("skyvoya.app");
    expect(sky).toHaveTextContent("Next.jsTailwind CSS+1");
    expect(sky).toHaveTextContent("Published");
    expect(sky).toHaveTextContent("2 days ago");
    expect(sky.querySelector('[data-slot="project-thumb"]')).toHaveAttribute(
      "src",
      expect.stringContaining("https://media.example/"),
    );
    expect(within(sky).getByRole("link", { name: "Edit Skyvoya" })).toHaveAttribute(
      "href",
      `/admin/projects/${id(0)}`,
    );
    expect(within(sky).getByRole("button", { name: "More actions for Skyvoya" })).toBeVisible();
    expect(screen.getByText(/Showing 5 of 5 · 4 published, 1 draft\./)).toBeInTheDocument();
  });

  it("[PRJ-030] tab, search and view live in the URL and the search matches stack items", async () => {
    const user = userEvent.setup();
    const { onUrlUpdate } = setup();
    await user.type(screen.getByRole("searchbox"), "konva");
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(rows()[0]).toHaveTextContent("Canvasly");
    await user.click(screen.getByRole("tab", { name: /Drafts/ }));
    await user.click(screen.getByRole("button", { name: "Grid view" }));
    await waitFor(() =>
      expect(onUrlUpdate.mock.calls.at(-1)![0].queryString).toBe("?q=konva&tab=drafts&view=grid"),
    );
  });

  it("[PRJ-031] a failing never-published draft shows the warning line and Continue instead of Edit and More", () => {
    setup();
    const draft = rowOf("Mobile app (new)");
    expect(draft).toHaveTextContent("Missing cover image and description");
    expect(within(draft).getByRole("link", { name: "Continue Mobile app (new)" })).toHaveAttribute(
      "href",
      `/admin/projects/${id(4)}`,
    );
    expect(within(draft).queryByRole("link", { name: /^Edit/ })).toBeNull();
    expect(within(draft).queryByRole("button", { name: /More actions/ })).toBeNull();
    expect(within(draft).getByText("—")).toBeInTheDocument();
  });

  it("[PRJ-031] a draft that passes every blocking check shows Edit and More", () => {
    const items = figmaItems();
    items[4] = item(4, {
      status: "draft",
      publishedAt: null,
      editing: { slug: "ready", name: "Ready draft", coverKey: cover(5) },
    });
    setup(list(items));
    const ready = rowOf("Ready draft");
    expect(within(ready).getByRole("link", { name: "Edit Ready draft" })).toBeInTheDocument();
    expect(within(ready).getByRole("button", { name: /More actions/ })).toBeInTheDocument();
  });

  it("[PRJ-032] the row menu: View on site off for a case-study-off project, Discard draft for a saved draft", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole("button", { name: "More actions for Skyvoya" }));
    let menu = await screen.findByRole("menu");
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((i) => i.textContent),
    ).toEqual(["Edit", "View on site", "Duplicate", "Move to drafts", "Delete"]);
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "More actions for Canvasly" }));
    menu = await screen.findByRole("menu");
    expect(within(menu).getByRole("menuitem", { name: "View on site" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "More actions for Basketly" }));
    menu = await screen.findByRole("menu");
    expect(within(menu).getByRole("menuitem", { name: "Discard draft" })).toBeInTheDocument();
  });

  it("[PRJ-032] Duplicate calls the API and shows a success toast", async () => {
    const user = userEvent.setup();
    fetchSpy.mockResolvedValueOnce(jsonResponse(201, { id: "copy" }));
    fetchSpy.mockResolvedValue(jsonResponse(200, list()));
    setup();
    await user.click(screen.getByRole("button", { name: "More actions for Skyvoya" }));
    await user.click(await screen.findByRole("menuitem", { name: "Duplicate" }));
    expect(await screen.findByText("Project duplicated")).toBeInTheDocument();
    expect(fetchSpy.mock.calls[0]![0]).toBe(`/api/admin/projects/${id(0)}/duplicate`);
    expect(refresh).toHaveBeenCalled();
  });

  it("[PRJ-032] Delete asks Delete this project? before calling the API", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole("button", { name: "More actions for Skyvoya" }));
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Delete this project?");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("[PRJ-033] checking rows shows the bulk bar with the count; × clears it", async () => {
    const user = userEvent.setup();
    setup();
    expect(screen.queryByRole("region", { name: "Bulk actions" })).toBeNull();
    await user.click(screen.getByRole("checkbox", { name: "Select Tripwell" }));
    const bar = screen.getByRole("region", { name: "Bulk actions" });
    expect(bar).toHaveTextContent("1 project selected");
    expect(
      within(bar)
        .getAllByRole("button")
        .map((b) => b.textContent || b.getAttribute("aria-label")),
    ).toEqual(["Publish", "Move to drafts", "Delete", "Clear selection"]);
    await user.click(screen.getByRole("checkbox", { name: "Select Skyvoya" }));
    expect(bar).toHaveTextContent("2 projects selected");
    await user.click(within(bar).getByRole("button", { name: "Clear selection" }));
    expect(screen.queryByRole("region", { name: "Bulk actions" })).toBeNull();
  });

  it("[PRJ-033] select-all checks every row of the current tab and search", async () => {
    const user = userEvent.setup();
    setup(list(), "?tab=published");
    await user.click(screen.getByRole("checkbox", { name: "Select all projects" }));
    expect(screen.getByRole("region", { name: "Bulk actions" })).toHaveTextContent(
      "4 projects selected",
    );
    expect(screen.getByRole("checkbox", { name: "Select all projects" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  it("[PRJ-033] the selection clears when the tab or the search changes", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole("checkbox", { name: "Select Skyvoya" }));
    await user.type(screen.getByRole("searchbox"), "sky");
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(screen.queryByRole("region", { name: "Bulk actions" })).toBeNull();
    expect(screen.getByRole("checkbox", { name: "Select Skyvoya" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
  });

  it("[PRJ-033] bulk Publish sends only the rows it changes and one toast counts the per-item results", async () => {
    const user = userEvent.setup();
    fetchSpy.mockResolvedValueOnce(
      jsonResponse(200, {
        results: [
          { id: id(3), ok: true, version: 5 },
          { id: id(4), ok: false, code: "validation_failed" },
        ],
      }),
    );
    fetchSpy.mockResolvedValue(jsonResponse(200, list()));
    setup();
    await user.click(screen.getByRole("checkbox", { name: "Select all projects" }));
    await user.click(screen.getByRole("button", { name: "Publish" }));
    expect(await screen.findByText("1 published · 1 needs fixes")).toBeInTheDocument();
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe("/api/admin/projects/bulk");
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({
      action: "publish",
      items: [
        { id: id(3), version: 4 },
        { id: id(4), version: 5 },
      ],
    });
    // The failed row and the rows the action skipped stay selected; the published one is unselected.
    await waitFor(() =>
      expect(screen.getByRole("checkbox", { name: "Select Basketly" })).toHaveAttribute(
        "aria-checked",
        "false",
      ),
    );
    expect(screen.getByRole("checkbox", { name: "Select Mobile app (new)" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  it("[PRJ-033] an internal error on one item counts as a failure in the toast", async () => {
    const user = userEvent.setup();
    fetchSpy.mockResolvedValueOnce(
      jsonResponse(200, {
        results: [
          { id: id(0), ok: true, version: 2 },
          { id: id(1), ok: false, code: "internal" },
        ],
      }),
    );
    fetchSpy.mockResolvedValue(jsonResponse(200, list()));
    setup();
    await user.click(screen.getByRole("checkbox", { name: "Select Skyvoya" }));
    await user.click(screen.getByRole("checkbox", { name: "Select Tripwell" }));
    await user.click(screen.getByRole("button", { name: "Move to drafts" }));
    expect(await screen.findByText("1 moved to drafts · 1 failed")).toBeInTheDocument();
  });

  it("[PRJ-033] a bulk answer with revalidated: false keeps the counts and says the site may lag", async () => {
    const user = userEvent.setup();
    fetchSpy.mockResolvedValueOnce(
      jsonResponse(200, {
        results: [
          { id: id(0), ok: true, version: 2 },
          { id: id(1), ok: true, version: 3 },
        ],
        revalidated: false,
      }),
    );
    fetchSpy.mockResolvedValue(jsonResponse(200, list()));
    setup();
    await user.click(screen.getByRole("checkbox", { name: "Select Skyvoya" }));
    await user.click(screen.getByRole("checkbox", { name: "Select Tripwell" }));
    await user.click(screen.getByRole("button", { name: "Move to drafts" }));
    expect(await screen.findByText("2 moved to drafts")).toBeInTheDocument();
    expect(
      screen.getByText("Saved, but the site may show the old version for a few minutes."),
    ).toBeInTheDocument();
  });

  it("[PRJ-033] bulk Delete asks Delete N projects? first", async () => {
    const user = userEvent.setup();
    fetchSpy.mockResolvedValueOnce(
      jsonResponse(200, {
        results: [
          { id: id(0), ok: true, version: null },
          { id: id(1), ok: true, version: null },
        ],
      }),
    );
    fetchSpy.mockResolvedValue(jsonResponse(200, list()));
    setup();
    await user.click(screen.getByRole("checkbox", { name: "Select Skyvoya" }));
    await user.click(screen.getByRole("checkbox", { name: "Select Tripwell" }));
    await user.click(screen.getByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Delete 2 projects?");
    expect(fetchSpy).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));
    expect(await screen.findByText("2 deleted")).toBeInTheDocument();
  });

  it("[PRJ-033] a failed bulk request shows the error toast and reloads the list", async () => {
    const user = userEvent.setup();
    fetchSpy.mockResolvedValueOnce(
      jsonResponse(500, { error: { code: "internal", message: "boom" } }),
    );
    fetchSpy.mockResolvedValue(jsonResponse(200, list()));
    setup();
    await user.click(screen.getByRole("checkbox", { name: "Select Skyvoya" }));
    await user.click(screen.getByRole("button", { name: "Move to drafts" }));
    expect(await screen.findByText("Couldn't save changes")).toBeInTheDocument();
    await waitFor(() => expect(fetchSpy.mock.calls[1]![0]).toBe("/api/admin/projects"));
    expect(refresh).toHaveBeenCalled();
  });

  it("[PRJ-034] Reorder switches to reorder mode: handles, Done, no bulk bar, list view forced", async () => {
    const user = userEvent.setup();
    setup(list(), "?view=grid");
    await user.click(screen.getByRole("checkbox", { name: "Select Skyvoya" }));
    await user.click(screen.getByRole("button", { name: /Reorder/ }));
    expect(screen.getByRole("button", { name: /Done/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("region", { name: "Bulk actions" })).toBeNull();
    expect(screen.queryByRole("checkbox", { name: /Select/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Reorder Skyvoya" })).toBeInTheDocument();
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Grid view" })).toBeDisabled();
  });

  it("[PRJ-034] Reorder is disabled while a tab other than All or a search is active", () => {
    setup(list(), "?tab=published");
    expect(screen.getByRole("button", { name: /Reorder/ })).toBeDisabled();
  });

  it("[PRJ-034] Reorder is disabled while a search is active", () => {
    setup(list(), "?q=sky");
    expect(screen.getByRole("button", { name: /Reorder/ })).toBeDisabled();
  });

  it("[PRJ-034] the keyboard move buttons are aria-disabled at the list ends and a move saves the order", async () => {
    const user = userEvent.setup();
    fetchSpy.mockResolvedValueOnce(jsonResponse(200, { orderVersion: 5 }));
    setup();
    await user.click(screen.getByRole("button", { name: /Reorder/ }));
    expect(screen.getByRole("button", { name: "Move Skyvoya up" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(screen.getByRole("button", { name: "Move Skyvoya down" })).not.toHaveAttribute(
      "aria-disabled",
    );
    expect(screen.getByRole("button", { name: "Move Mobile app (new) down" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await user.click(screen.getByRole("button", { name: "Move Skyvoya up" }));
    expect(fetchSpy).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Move Tripwell up" }));
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
    expect(JSON.parse(String((fetchSpy.mock.calls[0]![1] as RequestInit).body))).toEqual({
      ids: [id(1), id(0), id(2), id(3), id(4)],
      version: 4,
    });
    expect(rows()[0]).toHaveTextContent("Tripwell");
    expect(screen.getByRole("button", { name: "Move Tripwell up" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  it("[PRJ-034] the handle moves by keyboard with the live region text", async () => {
    const user = userEvent.setup();
    fetchSpy.mockResolvedValueOnce(jsonResponse(200, { orderVersion: 5 }));
    setup();
    await user.click(screen.getByRole("button", { name: /Reorder/ }));
    screen.getByRole("button", { name: "Reorder Tripwell" }).focus();
    await user.keyboard(" ");
    await user.keyboard("{ArrowUp}");
    expect(screen.getByText("Tripwell, position 1 of 5")).toBeInTheDocument();
    await user.keyboard(" ");
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
  });

  it("[PRJ-034] a failed order save reverts with the error toast", async () => {
    const user = userEvent.setup();
    fetchSpy.mockResolvedValueOnce(
      jsonResponse(500, { error: { code: "internal", message: "x" } }),
    );
    setup();
    await user.click(screen.getByRole("button", { name: /Reorder/ }));
    await user.click(screen.getByRole("button", { name: "Move Tripwell up" }));
    expect(await screen.findByText("Couldn't save changes")).toBeInTheDocument();
    expect(rows()[0]).toHaveTextContent("Skyvoya");
  });

  it("[PRJ-034] after a failed order save the queued saves are dropped, so the server keeps the order the list shows", async () => {
    const user = userEvent.setup();
    let fail!: (res: Response) => void;
    fetchSpy.mockImplementationOnce(() => new Promise<Response>((resolve) => (fail = resolve)));
    fetchSpy.mockResolvedValue(jsonResponse(200, { orderVersion: 5 }));
    setup();
    await user.click(screen.getByRole("button", { name: /Reorder/ }));
    await user.click(screen.getByRole("button", { name: "Move Tripwell up" }));
    await user.click(screen.getByRole("button", { name: "Move Canvasly up" }));
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
    await act(async () => fail(jsonResponse(500, { error: { code: "internal", message: "x" } })));
    expect(await screen.findByText("Couldn't save changes")).toBeInTheDocument();
    expect(rows()[0]).toHaveTextContent("Skyvoya");
    expect(rows()[1]).toHaveTextContent("Tripwell");
    expect(rows()[2]).toHaveTextContent("Canvasly");
    // The second move's save never reaches the server (it would persist the reverted first move).
    await new Promise((r) => setTimeout(r, 20));
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    // A move after the failure saves again, from the order the list shows.
    await user.click(screen.getByRole("button", { name: "Move Basketly up" }));
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(2));
    expect(JSON.parse(String((fetchSpy.mock.calls[1]![1] as RequestInit).body)).ids).toEqual([
      id(0),
      id(1),
      id(3),
      id(2),
      id(4),
    ]);
  });

  it("[PRJ-034] a 409 on the order reloads the list from the server", async () => {
    const user = userEvent.setup();
    const server = figmaItems();
    fetchSpy.mockResolvedValueOnce(
      jsonResponse(409, { error: { code: "version_conflict", message: "stale" } }),
    );
    fetchSpy.mockResolvedValueOnce(
      jsonResponse(200, {
        ...list([server[2]!, server[0]!, server[1]!, server[3]!, server[4]!]),
        orderVersion: 9,
      }),
    );
    setup();
    await user.click(screen.getByRole("button", { name: /Reorder/ }));
    await user.click(screen.getByRole("button", { name: "Move Tripwell up" }));
    expect(await screen.findByText(/The project order changed in another tab/)).toBeInTheDocument();
    await waitFor(() => expect(rows()[0]).toHaveTextContent("Canvasly"));
  });

  it("[PRJ-035] ?view=grid renders the rows as cards with the same checkbox, menu and Continue", async () => {
    const user = userEvent.setup();
    setup(list(), "?view=grid");
    expect(screen.queryByRole("table")).toBeNull();
    const grid = screen.getByRole("list", { name: "Projects" });
    const cards = within(grid).getAllByRole("listitem");
    expect(cards).toHaveLength(5);
    expect(cards[0]).toHaveTextContent("Skyvoya");
    expect(
      within(cards[0]!).getByRole("button", { name: "More actions for Skyvoya" }),
    ).toBeVisible();
    expect(
      within(cards[4]!).getByRole("link", { name: "Continue Mobile app (new)" }),
    ).toBeVisible();
    expect(cards[4]).toHaveTextContent("Missing cover image and description");
    await user.click(within(cards[1]!).getByRole("checkbox", { name: "Select Tripwell" }));
    expect(screen.getByRole("region", { name: "Bulk actions" })).toHaveTextContent(
      "1 project selected",
    );
  });

  it("[PRJ-035] the grid card's ⋯ is one size: the 40px round button of 109:5125 with a 44px hit area", () => {
    setup(list(), "?view=grid");
    const more = screen.getByRole("button", { name: "More actions for Skyvoya" });
    const classes = more.className.split(/\s+/);
    expect(classes).toContain("size-10");
    expect(classes).not.toContain("size-11");
    expect(classes).toContain("rounded-full");
    expect(classes).not.toContain("rounded-md");
    expect(classes).toContain("after:-inset-0.5");
  });

  it("[PRJ-036] first run shows No projects yet with Add project", () => {
    setup(list([]));
    expect(screen.getByText("No projects yet")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Add your first case study — a title, a cover image and 2 lines are enough to publish.",
      ),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /Add project/ })).toHaveLength(2);
  });

  it("[PRJ-036] an empty tab and a search without matches have their own copy", async () => {
    const user = userEvent.setup();
    setup(list(figmaItems().slice(0, 4)), "?tab=drafts");
    expect(screen.getByText("No drafts")).toBeInTheDocument();
    await user.type(screen.getByRole("searchbox"), "zzz");
    expect(await screen.findByText("No projects match “zzz”")).toBeInTheDocument();
  });

  it("[PRJ-085] list controls are named and the list has no axe violations", async () => {
    const { container } = setup();
    expect(screen.getByRole("checkbox", { name: "Select Skyvoya" })).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });
});
