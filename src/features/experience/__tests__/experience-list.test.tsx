import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { Toaster, toast } from "@/shared/ui/toast";
import { TooltipProvider } from "@/shared/ui/tooltip";
import { ExperienceList } from "../components/admin/experience-list";
import type { AdminExperienceList, AdminExperienceListItem } from "../schemas/experience";

const refresh = vi.fn();
const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh, push, replace: vi.fn() }),
}));

// The mobile list (lg:hidden in the browser) is covered by experience-mobile.test.tsx; jsdom applies no CSS.
vi.mock("../components/admin/mobile-experience-list", () => ({ MobileExperienceList: () => null }));

const now = new Date("2026-12-05T12:00:00Z");
const ids = [
  "00000000-0000-4000-8000-000000000001",
  "00000000-0000-4000-8000-000000000002",
  "00000000-0000-4000-8000-000000000003",
];

function row(i: number, over: Partial<AdminExperienceListItem> = {}): AdminExperienceListItem {
  const base: AdminExperienceListItem[] = [
    {
      id: ids[0]!,
      slug: "kestrel-labs",
      status: "published",
      position: 0,
      role: "Software Engineer",
      company: "Kestrel Labs",
      location: "Lisbon, Portugal",
      startMonth: "2026-08",
      endMonth: null,
      isCurrent: true,
      logoKey: null,
      logoVariants: [],
      hasDraft: false,
      showDetailsLink: true,
      version: 3,
      publishedAt: new Date("2026-12-03T12:00:00Z"),
      draftUpdatedAt: null,
      updatedAt: new Date("2026-12-03T12:00:00Z"),
    },
    {
      id: ids[1]!,
      slug: "halcyon-software",
      status: "published",
      position: 1,
      role: "Software Engineer",
      company: "Halcyon Software",
      location: "Lisbon, Portugal",
      startMonth: "2025-07",
      endMonth: "2026-08",
      isCurrent: false,
      logoKey: null,
      logoVariants: [],
      hasDraft: false,
      showDetailsLink: true,
      version: 2,
      publishedAt: new Date("2026-11-14T12:00:00Z"),
      draftUpdatedAt: null,
      updatedAt: new Date("2026-11-14T12:00:00Z"),
    },
    {
      id: ids[2]!,
      slug: "halcyon-software-2",
      status: "draft",
      position: 2,
      role: "Jr. Software Engineer",
      company: "Halcyon Software",
      location: "Lisbon, Portugal",
      startMonth: "2022-10",
      endMonth: "2025-06",
      isCurrent: false,
      logoKey: null,
      logoVariants: [],
      hasDraft: true,
      showDetailsLink: true,
      version: 1,
      publishedAt: null,
      draftUpdatedAt: new Date("2026-11-14T12:00:00Z"),
      updatedAt: new Date("2026-11-14T12:00:00Z"),
    },
  ];
  return { ...base[i]!, ...over };
}

function list(items = [row(0), row(1), row(2)]): AdminExperienceList {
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
  const view = render(<ExperienceList initial={initial} now={now.toISOString()} />, { wrapper });
  return { ...view, onUrlUpdate };
}

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("ExperienceList (/admin/experience)", () => {
  let fetchSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    refresh.mockClear();
    push.mockClear();
    act(() => toast.dismissAll());
    fetchSpy = vi.spyOn(globalThis, "fetch");
  });
  afterEach(() => fetchSpy.mockRestore());

  it("[EXP-030] renders the header, tabs with counts, search and one row per role", () => {
    setup();
    expect(screen.getByRole("heading", { level: 1, name: "Experience" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Preview section/ })).toHaveAttribute(
      "href",
      "/#experience",
    );
    expect(screen.getByRole("link", { name: /Preview section/ })).toHaveAttribute(
      "target",
      "_blank",
    );
    expect(screen.getByRole("link", { name: /Add experience/ })).toHaveAttribute(
      "href",
      "/admin/experience/new",
    );
    const tabs = screen.getByRole("tablist");
    expect(within(tabs).getByRole("tab", { name: /All/ })).toHaveTextContent("All3");
    expect(within(tabs).getByRole("tab", { name: /Published/ })).toHaveTextContent("Published2");
    expect(within(tabs).getByRole("tab", { name: /Drafts/ })).toHaveTextContent("Drafts1");
    expect(
      screen.getByRole("searchbox", { name: "Search roles or companies…" }),
    ).toBeInTheDocument();
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows).toHaveLength(3);
    const first = rows[0]!;
    expect(first).toHaveTextContent("Software Engineer");
    expect(first).toHaveTextContent("Kestrel Labs · Lisbon, Portugal");
    expect(first).toHaveTextContent("Aug 2026 – Present");
    expect(within(first).getByText("Present")).toHaveClass("text-brand-foreground");
    expect(first).toHaveTextContent("Published");
    expect(first).toHaveTextContent("2 days ago");
    expect(within(first).getByText("KL")).toBeInTheDocument();
    expect(
      within(first).getByRole("link", { name: "Edit Software Engineer · Kestrel Labs" }),
    ).toHaveAttribute("href", `/admin/experience/${ids[0]}`);
    expect(within(rows[2]!).getByText("Draft")).toBeInTheDocument();
    expect(screen.getByText(/Drafts never appear on the site/)).toBeInTheDocument();
  });

  it("[EXP-030] the tab and the search are kept in the URL (?tab=, ?q=)", async () => {
    const { onUrlUpdate } = setup();
    fireEvent.click(screen.getByRole("tab", { name: /Drafts/ }));
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled());
    expect(onUrlUpdate.mock.calls.at(-1)![0].queryString).toBe("?tab=drafts");
    expect(screen.getAllByRole("row").slice(1)).toHaveLength(1);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "halcyon" } });
    await waitFor(() =>
      expect(onUrlUpdate.mock.calls.at(-1)![0].queryString).toBe("?tab=drafts&q=halcyon"),
    );
  });

  it("[EXP-030] a URL with ?tab=published&q=kestrel opens filtered", () => {
    setup(list(), "?tab=published&q=kestrel");
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveTextContent("Kestrel Labs");
  });

  it("[EXP-031] the row menu has Edit, View on site, Duplicate, Move to drafts and Delete", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getAllByRole("button", { name: /More actions/ })[0]!);
    const menu = await screen.findByRole("menu");
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((i) => i.textContent),
    ).toEqual(["Edit", "View on site", "Duplicate", "Move to drafts", "Delete"]);
    expect(within(menu).getByRole("menuitem", { name: "View on site" })).not.toHaveAttribute(
      "aria-disabled",
    );
  });

  it("[EXP-031] on a draft the menu hides Move to drafts and disables View on site", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getAllByRole("button", { name: /More actions/ })[2]!);
    const menu = await screen.findByRole("menu");
    expect(within(menu).queryByRole("menuitem", { name: "Move to drafts" })).toBeNull();
    expect(within(menu).getByRole("menuitem", { name: "View on site" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  it("[EXP-031] View on site is disabled when the detail page is off", async () => {
    const user = userEvent.setup();
    setup(list([row(0, { showDetailsLink: false }), row(1), row(2)]));
    await user.click(screen.getAllByRole("button", { name: /More actions/ })[0]!);
    const menu = await screen.findByRole("menu");
    expect(within(menu).getByRole("menuitem", { name: "View on site" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  it("[EXP-031] Duplicate calls the API and shows a success toast", async () => {
    const user = userEvent.setup();
    fetchSpy.mockResolvedValueOnce(jsonResponse(201, { id: "new" }));
    setup();
    await user.click(screen.getAllByRole("button", { name: /More actions/ })[0]!);
    await user.click(await screen.findByRole("menuitem", { name: "Duplicate" }));
    await waitFor(() =>
      expect(fetchSpy).toHaveBeenCalledWith(
        `/api/admin/experience/${ids[0]}/duplicate`,
        expect.objectContaining({ method: "POST" }),
      ),
    );
    expect(await screen.findByText("Role duplicated")).toBeInTheDocument();
    expect(refresh).toHaveBeenCalled();
  });

  it("[EXP-031] Delete asks in a destructive dialog, then deletes", async () => {
    const user = userEvent.setup();
    fetchSpy.mockResolvedValueOnce(jsonResponse(200, { ok: true }));
    setup();
    await user.click(screen.getAllByRole("button", { name: /More actions/ })[1]!);
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Delete this role?");
    expect(dialog).toHaveTextContent(
      "It is removed from the site and the admin. This can't be undone.",
    );
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() =>
      expect(fetchSpy).toHaveBeenCalledWith(
        `/api/admin/experience/${ids[1]}`,
        expect.objectContaining({ method: "DELETE", body: JSON.stringify({ version: 2 }) }),
      ),
    );
    expect(await screen.findByText("Role deleted")).toBeInTheDocument();
  });

  it("[EXP-031] an API error shows the error toast", async () => {
    const user = userEvent.setup();
    fetchSpy.mockResolvedValueOnce(
      jsonResponse(500, { error: { code: "internal", message: "boom" } }),
    );
    setup();
    await user.click(screen.getAllByRole("button", { name: /More actions/ })[0]!);
    await user.click(await screen.findByRole("menuitem", { name: "Move to drafts" }));
    expect(await screen.findByText("Couldn't save changes")).toBeInTheDocument();
  });

  it("[EXP-044] Discard draft shows only for a published role with a saved draft", async () => {
    const user = userEvent.setup();
    setup(list([row(0, { hasDraft: true }), row(1), row(2)]));
    const items = async (i: number) => {
      await user.click(screen.getAllByRole("button", { name: /More actions/ })[i]!);
      const menu = await screen.findByRole("menu");
      const names = within(menu)
        .getAllByRole("menuitem")
        .map((m) => m.textContent);
      await user.keyboard("{Escape}");
      await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
      return names;
    };
    expect(await items(0)).toEqual([
      "Edit",
      "View on site",
      "Duplicate",
      "Move to drafts",
      "Discard draft",
      "Delete",
    ]);
    expect(await items(1)).not.toContain("Discard draft");
    // A never-published role's draft is its only content: no Discard draft.
    expect(await items(2)).not.toContain("Discard draft");
  });

  it("[EXP-044] Discard draft asks first, then discards with the version and refreshes", async () => {
    const user = userEvent.setup();
    fetchSpy.mockResolvedValueOnce(jsonResponse(200, { id: ids[0] }));
    setup(list([row(0, { hasDraft: true }), row(1), row(2)]));
    await user.click(screen.getAllByRole("button", { name: /More actions/ })[0]!);
    await user.click(await screen.findByRole("menuitem", { name: "Discard draft" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Discard the saved draft?");
    expect(dialog).toHaveTextContent("The live site doesn't change.");
    expect(fetchSpy).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "Discard draft" }));
    await waitFor(() =>
      expect(fetchSpy).toHaveBeenCalledWith(
        `/api/admin/experience/${ids[0]}/discard`,
        expect.objectContaining({ method: "POST", body: JSON.stringify({ version: 3 }) }),
      ),
    );
    expect(await screen.findByText("Draft discarded")).toBeInTheDocument();
    expect(refresh).toHaveBeenCalled();
  });

  it("[EXP-044] Cancel in the Discard draft dialog sends nothing", async () => {
    const user = userEvent.setup();
    setup(list([row(0, { hasDraft: true }), row(1), row(2)]));
    await user.click(screen.getAllByRole("button", { name: /More actions/ })[0]!);
    await user.click(await screen.findByRole("menuitem", { name: "Discard draft" }));
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Cancel" }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("[EXP-044] a 409 on Discard draft offers Reload, which reloads the list", async () => {
    const user = userEvent.setup();
    fetchSpy
      .mockResolvedValueOnce(
        jsonResponse(409, { error: { code: "version_conflict", message: "stale" } }),
      )
      .mockResolvedValueOnce(jsonResponse(200, list()));
    setup(list([row(0, { hasDraft: true }), row(1), row(2)]));
    await user.click(screen.getAllByRole("button", { name: /More actions/ })[0]!);
    await user.click(await screen.findByRole("menuitem", { name: "Discard draft" }));
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Discard draft" }),
    );
    expect(
      await screen.findByText("This role changed in another tab. Reload to see the latest."),
    ).toBeInTheDocument();
    expect(refresh).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Reload" }));
    await waitFor(() =>
      expect(fetchSpy).toHaveBeenCalledWith("/api/admin/experience", expect.anything()),
    );
    expect(refresh).toHaveBeenCalled();
  });

  it("[EXP-032] keyboard reorder announces the position and saves the new order", async () => {
    fetchSpy.mockResolvedValueOnce(jsonResponse(200, { orderVersion: 5 }));
    setup();
    const handle = screen.getByRole("button", { name: "Reorder Jr. Software Engineer" });
    fireEvent.keyDown(handle, { key: " " });
    fireEvent.keyDown(handle, { key: "ArrowUp" });
    expect(screen.getByText("Jr. Software Engineer, position 2 of 3")).toBeInTheDocument();
    fireEvent.keyDown(handle, { key: " " });
    await waitFor(() =>
      expect(fetchSpy).toHaveBeenCalledWith(
        "/api/admin/experience/order",
        expect.objectContaining({
          method: "PUT",
          body: JSON.stringify({ ids: [ids[0], ids[2], ids[1]], version: 4 }),
        }),
      ),
    );
    const roles = screen
      .getAllByRole("row")
      .slice(1)
      .map((r) => within(r).getAllByText(/Engineer/)[0]!.textContent);
    expect(roles).toEqual(["Software Engineer", "Jr. Software Engineer", "Software Engineer"]);
  });

  it("[EXP-032] Escape cancels a keyboard move", () => {
    setup();
    const handle = screen.getByRole("button", { name: "Reorder Jr. Software Engineer" });
    fireEvent.keyDown(handle, { key: " " });
    fireEvent.keyDown(handle, { key: "ArrowUp" });
    fireEvent.keyDown(handle, { key: "Escape" });
    expect(screen.getAllByRole("row")[3]).toHaveTextContent("Jr. Software Engineer");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("[EXP-032] a failed save reverts the order with the error toast", async () => {
    fetchSpy.mockResolvedValueOnce(
      jsonResponse(500, { error: { code: "internal", message: "boom" } }),
    );
    setup();
    const handle = screen.getByRole("button", { name: "Reorder Jr. Software Engineer" });
    fireEvent.keyDown(handle, { key: " " });
    fireEvent.keyDown(handle, { key: "ArrowUp" });
    fireEvent.keyDown(handle, { key: " " });
    expect(await screen.findByText("Couldn't save changes")).toBeInTheDocument();
    expect(screen.getAllByRole("row")[3]).toHaveTextContent("Jr. Software Engineer");
  });

  it("[EXP-032] a 409 reloads the list", async () => {
    fetchSpy
      .mockResolvedValueOnce(
        jsonResponse(409, { error: { code: "version_conflict", message: "stale" } }),
      )
      .mockResolvedValueOnce(jsonResponse(200, list([row(1), row(0), row(2)])));
    setup();
    const handle = screen.getByRole("button", { name: "Reorder Jr. Software Engineer" });
    fireEvent.keyDown(handle, { key: " " });
    fireEvent.keyDown(handle, { key: "ArrowUp" });
    fireEvent.keyDown(handle, { key: " " });
    await waitFor(() =>
      expect(fetchSpy).toHaveBeenCalledWith("/api/admin/experience", expect.anything()),
    );
    await waitFor(() =>
      expect(screen.getAllByRole("row")[1]).toHaveTextContent("Halcyon Software"),
    );
    expect(
      screen.getByText("The list order changed in another tab. Reload to see the latest."),
    ).toBeInTheDocument();
  });

  it("[EXP-032] two quick reorders save one after the other, the second with the first's new version", async () => {
    let first!: (r: Response) => void;
    fetchSpy
      .mockImplementationOnce(() => new Promise<Response>((r) => (first = r)))
      .mockResolvedValueOnce(jsonResponse(200, { orderVersion: 6 }));
    setup();
    const handle = () => screen.getByRole("button", { name: "Reorder Jr. Software Engineer" });
    fireEvent.keyDown(handle(), { key: " " });
    fireEvent.keyDown(handle(), { key: "ArrowUp" });
    fireEvent.keyDown(handle(), { key: " " });
    fireEvent.keyDown(handle(), { key: " " });
    fireEvent.keyDown(handle(), { key: "ArrowUp" });
    fireEvent.keyDown(handle(), { key: " " });
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
    await act(async () => first(jsonResponse(200, { orderVersion: 5 })));
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(2));
    const bodies = fetchSpy.mock.calls.map((c: unknown[]) =>
      JSON.parse(String((c[1] as RequestInit).body)),
    );
    expect(bodies[0]).toEqual({ ids: [ids[0], ids[2], ids[1]], version: 4 });
    expect(bodies[1]).toEqual({ ids: [ids[2], ids[0], ids[1]], version: 5 });
    expect(screen.queryByText(/changed in another tab/)).toBeNull();
  });

  it("[EXP-032] after a failed save the queued saves are dropped, so the server keeps the order the list shows", async () => {
    let first!: (r: Response) => void;
    fetchSpy
      .mockImplementationOnce(() => new Promise<Response>((r) => (first = r)))
      .mockResolvedValue(jsonResponse(200, { orderVersion: 6 }));
    setup();
    const handle = () => screen.getByRole("button", { name: "Reorder Jr. Software Engineer" });
    fireEvent.keyDown(handle(), { key: " " });
    fireEvent.keyDown(handle(), { key: "ArrowUp" });
    fireEvent.keyDown(handle(), { key: " " });
    fireEvent.keyDown(handle(), { key: " " });
    fireEvent.keyDown(handle(), { key: "ArrowUp" });
    fireEvent.keyDown(handle(), { key: " " });
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
    await act(async () =>
      first(jsonResponse(500, { error: { code: "internal", message: "boom" } })),
    );
    expect(await screen.findByText("Couldn't save changes")).toBeInTheDocument();
    expect(screen.getAllByRole("row")[3]).toHaveTextContent("Jr. Software Engineer");
    await new Promise((r) => setTimeout(r, 20));
    // The second move (which carries the reverted first one) never reaches the server.
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("[EXP-030] new server data (a refresh or a revisit) replaces the list state", () => {
    const view = setup(list([row(0), row(1)]));
    expect(screen.getAllByRole("row")).toHaveLength(3);
    view.rerender(
      <ExperienceList initial={list([row(0), row(1), row(2)])} now={now.toISOString()} />,
    );
    expect(screen.getAllByRole("row")).toHaveLength(4);
    expect(screen.getByText("Jr. Software Engineer")).toBeInTheDocument();
  });

  it("[EXP-032] handles are disabled while a search or another tab is active", () => {
    setup(list(), "?q=kestrel");
    expect(screen.getByRole("button", { name: "Reorder Software Engineer" })).toBeDisabled();
  });

  it("[EXP-033] an empty list shows the empty state with Add experience", () => {
    setup(list([]));
    expect(screen.getByText("No roles yet")).toBeInTheDocument();
    expect(
      screen.getByText("Add the places you've worked; they appear in the Experience section."),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /Add experience/ })).toHaveLength(2);
  });

  it("[EXP-033] an empty tab shows No drafts", () => {
    setup(list([row(0), row(1)]), "?tab=drafts");
    expect(screen.getByText("No drafts")).toBeInTheDocument();
  });

  it("[EXP-033] an empty Published tab shows No published roles", () => {
    setup(list([row(2)]), "?tab=published");
    expect(screen.getByText("No published roles")).toBeInTheDocument();
  });

  it("[EXP-033] no search match names the query", () => {
    setup(list(), "?q=zzz");
    expect(screen.getByText("No roles match “zzz”")).toBeInTheDocument();
  });

  it("[EXP-085] the list has no axe violations", async () => {
    const { container } = setup();
    await act(async () => {});
    expect(await axe(container)).toHaveNoViolations();
  });
});
