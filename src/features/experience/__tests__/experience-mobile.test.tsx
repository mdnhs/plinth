import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { LeaveDialog, useMobileAppBar, useUnsavedChanges } from "@/features/admin-shell/client";
import type { ExperienceSnapshotRow } from "@/server/db/schema";
import { Toaster } from "@/shared/ui/toast";
import { TooltipProvider } from "@/shared/ui/tooltip";
import {
  ExperienceEditor,
  type ExperienceEditorProps,
} from "../components/admin/experience-editor";
import { ExperienceList } from "../components/admin/experience-list";
import {
  emptyExperienceEditable,
  type AdminExperience,
  type AdminExperienceList,
  type AdminExperienceListItem,
} from "../schemas/experience";

const refresh = vi.fn();
const push = vi.fn();
const replace = vi.fn();
const pathname = "/admin/experience/00000000-0000-4000-8000-000000000000";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh, push, replace }),
  usePathname: () => pathname,
}));
vi.mock("@/shared/ui/rich-text-editor", () => ({
  RichTextEditor: ({ label }: { label: string }) => <textarea aria-label={label} />,
}));

const now = new Date("2026-12-05T12:00:00Z");
const ids = [
  "00000000-0000-4000-8000-000000000001",
  "00000000-0000-4000-8000-000000000002",
  "00000000-0000-4000-8000-000000000003",
];

function item(i: number, over: Partial<AdminExperienceListItem> = {}): AdminExperienceListItem {
  const common = {
    location: "Lisbon, Portugal",
    logoKey: null,
    logoVariants: [],
    showDetailsLink: true,
    draftUpdatedAt: null,
  };
  const rows: AdminExperienceListItem[] = [
    {
      ...common,
      id: ids[0]!,
      slug: "kestrel-labs",
      status: "published",
      position: 0,
      role: "Software Engineer",
      company: "Kestrel Labs",
      startMonth: "2026-08",
      endMonth: null,
      isCurrent: true,
      hasDraft: false,
      version: 3,
      publishedAt: new Date("2026-12-03T12:00:00Z"),
      updatedAt: new Date("2026-12-03T12:00:00Z"),
    },
    {
      ...common,
      id: ids[1]!,
      slug: "halcyon-software",
      status: "published",
      position: 1,
      role: "Software Engineer",
      company: "Halcyon Software",
      startMonth: "2025-07",
      endMonth: "2026-08",
      isCurrent: false,
      hasDraft: false,
      version: 2,
      publishedAt: new Date("2026-11-14T12:00:00Z"),
      updatedAt: new Date("2026-11-14T12:00:00Z"),
    },
    {
      ...common,
      id: ids[2]!,
      slug: "halcyon-software-2",
      status: "draft",
      position: 2,
      role: "Jr. Software Engineer",
      company: "Halcyon Software",
      startMonth: "2022-10",
      endMonth: "2025-06",
      isCurrent: false,
      hasDraft: true,
      version: 1,
      publishedAt: null,
      updatedAt: new Date("2026-11-14T12:00:00Z"),
    },
  ];
  return { ...rows[i]!, ...over };
}

function list(items = [item(0), item(1), item(2)]): AdminExperienceList {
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
  const view = render(<ExperienceList initial={initial} now={now.toISOString()} />, { wrapper });
  return { ...view, onUrlUpdate, mobile: within(screen.getByTestId("experience-mobile-list")) };
}

function kestrel(over: Partial<ExperienceSnapshotRow> = {}): ExperienceSnapshotRow {
  return {
    ...emptyExperienceEditable(),
    slug: "kestrel-labs",
    role: "Software Engineer",
    company: "Kestrel Labs",
    location: "Lisbon, Portugal",
    startMonth: "2026-08",
    isCurrent: true,
    summary: "Own features end-to-end.",
    skills: ["Next.js", "TypeScript", "Design Systems"],
    ...over,
  };
}

function role(over: Partial<AdminExperience> = {}): AdminExperience {
  return {
    id: ids[0]!,
    status: "published",
    editing: kestrel(),
    published: kestrel(),
    hasDraft: false,
    version: 3,
    position: 0,
    publishedAt: new Date("2026-12-03T12:00:00Z"),
    draftUpdatedAt: null,
    updatedAt: new Date("2026-12-03T12:00:00Z"),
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

function setupEditor(props: Partial<ExperienceEditorProps> = {}) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <TooltipProvider>
      {children}
      <LeaveDialog />
      <Toaster />
    </TooltipProvider>
  );
  const view = render(
    <ExperienceEditor
      role={role()}
      siteHost="alexrivera.dev"
      ownerName="Alex Rivera"
      skillPool={[]}
      now={now.toISOString()}
      {...props}
    />,
    { wrapper },
  );
  return { ...view, mobile: within(screen.getByTestId("experience-mobile-editor")) };
}

let fetchSpy: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  refresh.mockClear();
  push.mockClear();
  replace.mockClear();
  useUnsavedChanges.getState().reset();
  fetchSpy = vi.spyOn(globalThis, "fetch");
});
afterEach(() => {
  fetchSpy.mockRestore();
  vi.useRealTimers();
});

describe("Mobile Experience list (108:5117)", () => {
  it("[EXP-050] shows the filter with counts, one card per role and the long-press hint", () => {
    const { mobile } = setupList();
    const filter = mobile.getByRole("radiogroup", { name: "Filter roles" });
    expect(
      within(filter)
        .getAllByRole("radio")
        .map((r) => r.textContent),
    ).toEqual(["All · 3", "Published · 2", "Drafts · 1"]);
    const cards = mobile.getAllByTestId("experience-mobile-card");
    expect(cards).toHaveLength(3);
    const first = cards[0]!;
    expect(within(first).getByRole("link", { name: "Software Engineer" })).toHaveAttribute(
      "href",
      `/admin/experience/${ids[0]}`,
    );
    expect(first).toHaveTextContent("Kestrel Labs");
    expect(first).toHaveTextContent("Aug 2026 – Present");
    expect(within(first).getByText("Present")).toHaveClass("text-brand-foreground");
    expect(first).toHaveTextContent("Published");
    expect(within(first).getByText("KL")).toBeInTheDocument();
    expect(
      within(first).getByRole("button", { name: "More actions for Software Engineer" }),
    ).toBeInTheDocument();
    expect(within(cards[2]!).getByText("Draft")).toBeInTheDocument();
    expect(mobile.getByText("Long-press a card to reorder")).toBeInTheDocument();
  });

  it("[EXP-050] the filter is kept in the URL and filters the cards", async () => {
    const { mobile, onUrlUpdate } = setupList();
    fireEvent.click(mobile.getByRole("radio", { name: "Drafts · 1" }));
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled());
    expect(onUrlUpdate.mock.calls.at(-1)![0].queryString).toBe("?tab=drafts");
    expect(mobile.getAllByTestId("experience-mobile-card")).toHaveLength(1);
  });

  it("[EXP-050] Space on a card's reorder handle picks it up, ↓ moves it and Space saves the order", async () => {
    fetchSpy.mockResolvedValue(json(200, { orderVersion: 5 }));
    const { mobile } = setupList();
    const first = mobile.getAllByRole("button", { name: "Reorder Software Engineer" })[0]!;
    fireEvent.keyDown(first, { key: " " });
    fireEvent.keyDown(first, { key: "ArrowDown" });
    expect(mobile.getByText(/position 2 of 3/)).toBeInTheDocument();
    fireEvent.keyDown(first, { key: " " });
    await waitFor(() => expect(fetchSpy).toHaveBeenCalled());
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(String(url)).toBe("/api/admin/experience/order");
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({
      ids: [ids[1], ids[0], ids[2]],
      version: 4,
    });
    expect(mobile.getAllByTestId("experience-mobile-card")[0]).toHaveTextContent(
      "Halcyon Software",
    );
  });

  it("[EXP-050] a long press lifts the card for dragging; a short press does not", () => {
    vi.useFakeTimers();
    const { mobile } = setupList();
    const card = mobile.getAllByTestId("experience-mobile-card")[1]!;
    fireEvent.pointerDown(card, { pointerType: "touch", clientX: 50, clientY: 50 });
    act(() => vi.advanceTimersByTime(200));
    fireEvent.pointerUp(window);
    expect(card).not.toHaveAttribute("data-moving");
    fireEvent.pointerDown(card, { pointerType: "touch", clientX: 50, clientY: 50 });
    act(() => vi.advanceTimersByTime(600));
    expect(card).toHaveAttribute("data-moving");
    fireEvent.pointerUp(window);
    expect(card).not.toHaveAttribute("data-moving");
    // The click that follows a drag is swallowed for one task only.
    act(() => vi.advanceTimersByTime(1));
  });

  it("[EXP-050] reorder is off while a filter is active, and the long-press hint is not shown", () => {
    const { mobile } = setupList(list(), "?tab=published");
    for (const handle of mobile.getAllByRole("button", { name: /^Reorder / })) {
      expect(handle).toBeDisabled();
    }
    expect(mobile.queryByText("Long-press a card to reorder")).not.toBeInTheDocument();
  });

  it("[EXP-050] a desktop ?q= is ignored on mobile (no search field there): every card shows and reorder stays on", () => {
    const { mobile } = setupList(list(), "?q=halcyon");
    expect(mobile.getAllByTestId("experience-mobile-card")).toHaveLength(3);
    expect(mobile.queryByText(/No roles match/)).not.toBeInTheDocument();
    for (const handle of mobile.getAllByRole("button", { name: /^Reorder / })) {
      expect(handle).toBeEnabled();
    }
    expect(mobile.getByText("Long-press a card to reorder")).toBeInTheDocument();
  });

  it("[EXP-050] a touch long press on a card does not open the browser's context menu", () => {
    vi.useFakeTimers();
    const { mobile } = setupList();
    const card = mobile.getAllByTestId("experience-mobile-card")[1]!;
    fireEvent.pointerDown(card, { pointerType: "touch", clientX: 50, clientY: 50 });
    // Android fires contextmenu while the finger is held, before React has re-rendered the lifted card.
    expect(fireEvent.contextMenu(card)).toBe(false);
    act(() => vi.advanceTimersByTime(600));
    expect(fireEvent.contextMenu(card)).toBe(false);
    fireEvent.pointerUp(window);
    act(() => vi.advanceTimersByTime(1));
    expect(fireEvent.contextMenu(card)).toBe(true);
  });
});

describe("Mobile actions sheet (108:5227)", () => {
  it("[EXP-051] ⋯ opens a sheet titled with the role and Company · Status, with the actions", () => {
    const { mobile } = setupList();
    fireEvent.click(
      mobile.getAllByRole("button", { name: "More actions for Software Engineer" })[0]!,
    );
    const sheet = screen.getByRole("dialog", { name: "Software Engineer" });
    expect(within(sheet).getByText("Kestrel Labs · Published")).toBeInTheDocument();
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
      `/admin/experience/${ids[0]}`,
    );
    expect(within(sheet).getByRole("button", { name: "View on site" })).toBeEnabled();
    expect(within(sheet).getByRole("separator")).toBeInTheDocument();
  });

  it("[EXP-051] closing the sheet returns focus to the ⋯ button that opened it", async () => {
    const { mobile } = setupList();
    const trigger = mobile.getAllByRole("button", {
      name: "More actions for Software Engineer",
    })[0]!;
    trigger.focus();
    fireEvent.click(trigger);
    const sheet = screen.getByRole("dialog", { name: "Software Engineer" });
    fireEvent.keyDown(sheet, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it("[EXP-051] on a draft the sheet hides Move to drafts and disables View on site", () => {
    const { mobile } = setupList();
    fireEvent.click(mobile.getAllByRole("button", { name: /More actions/ })[2]!);
    const sheet = screen.getByRole("dialog", { name: "Jr. Software Engineer" });
    expect(within(sheet).getByText("Halcyon Software · Draft")).toBeInTheDocument();
    expect(within(sheet).queryByRole("button", { name: "Move to drafts" })).toBeNull();
    expect(within(sheet).getByRole("button", { name: "View on site" })).toBeDisabled();
  });

  it("[EXP-051] Duplicate runs the API with the success toast and reloads the list", async () => {
    fetchSpy.mockResolvedValueOnce(json(201, {})).mockResolvedValue(json(200, list()));
    const { mobile } = setupList();
    fireEvent.click(mobile.getAllByRole("button", { name: /More actions/ })[0]!);
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Duplicate" }));
    await screen.findByText("Role duplicated");
    expect(String(fetchSpy.mock.calls[0]![0])).toBe(`/api/admin/experience/${ids[0]}/duplicate`);
    expect(refresh).toHaveBeenCalled();
  });

  it("[EXP-051] Delete asks for confirmation before deleting", async () => {
    fetchSpy.mockResolvedValueOnce(json(200, { ok: true })).mockResolvedValue(json(200, list()));
    const { mobile } = setupList();
    fireEvent.click(mobile.getAllByRole("button", { name: /More actions/ })[0]!);
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    const confirm = await screen.findByRole("dialog", { name: "Delete this role?" });
    expect(fetchSpy).not.toHaveBeenCalled();
    fireEvent.click(within(confirm).getByRole("button", { name: "Delete" }));
    await screen.findByText("Role deleted");
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(String(url)).toBe(`/api/admin/experience/${ids[0]}`);
    expect((init as RequestInit).method).toBe("DELETE");
  });

  it("[EXP-054] the sheet offers Discard draft only for a published role with a saved draft", () => {
    const { mobile } = setupList(list([item(0, { hasDraft: true }), item(1), item(2)]));
    const open = (i: number) => {
      fireEvent.click(mobile.getAllByRole("button", { name: /More actions/ })[i]!);
      return screen.getByRole("dialog");
    };
    expect(within(open(0)).getByRole("button", { name: "Discard draft" })).toBeEnabled();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(within(open(1)).queryByRole("button", { name: "Discard draft" })).toBeNull();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    // Never published: the draft is the role's only content.
    expect(within(open(2)).queryByRole("button", { name: "Discard draft" })).toBeNull();
  });

  it("[EXP-054] Discard draft confirms, then discards with the version and reloads the list", async () => {
    fetchSpy.mockResolvedValueOnce(json(200, {})).mockResolvedValue(json(200, list()));
    const { mobile } = setupList(list([item(0, { hasDraft: true }), item(1), item(2)]));
    fireEvent.click(mobile.getAllByRole("button", { name: /More actions/ })[0]!);
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Discard draft" }),
    );
    const confirm = await screen.findByRole("dialog", { name: "Discard the saved draft?" });
    expect(fetchSpy).not.toHaveBeenCalled();
    fireEvent.click(within(confirm).getByRole("button", { name: "Discard draft" }));
    await screen.findByText("Draft discarded");
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(String(url)).toBe(`/api/admin/experience/${ids[0]}/discard`);
    expect((init as RequestInit).method).toBe("POST");
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({
      version: item(0).version,
    });
    expect(refresh).toHaveBeenCalled();
  });
});

describe("Mobile Edit experience (109:4940)", () => {
  afterEach(() => useMobileAppBar.getState().clearTrailing());

  it("[EXP-052] the status row reads Live for a published role and the desktop meta for a draft", () => {
    const { mobile, unmount } = setupEditor();
    const status = mobile.getByTestId("experience-mobile-status");
    expect(status).toHaveTextContent("Published");
    expect(status).toHaveTextContent("Live · edits stay private until you publish");
    unmount();
    const draft = setupEditor({ role: role({ status: "draft", publishedAt: null }) });
    expect(draft.mobile.getByTestId("experience-mobile-status")).toHaveTextContent(
      "Draft · never published",
    );
  });

  it("[EXP-052] Basics has Role, Company, Start, End (Present while current) and the current switch", () => {
    const { mobile } = setupEditor();
    const basics = mobile.getByTestId("experience-mobile-basics");
    expect(mobile.getByText("Basics")).toBeInTheDocument();
    expect(within(basics).getByLabelText("Role")).toHaveValue("Software Engineer");
    expect(within(basics).getByLabelText("Company")).toHaveValue("Kestrel Labs");
    expect(within(basics).getByLabelText("Start")).toHaveValue("2026-08");
    expect(within(basics).getByLabelText("End")).toHaveValue("Present");
    expect(within(basics).getByLabelText("End")).toBeDisabled();
    const toggle = within(basics).getByRole("switch", { name: "I currently work here" });
    expect(toggle).toBeChecked();
    expect(basics).toHaveTextContent("Shows “Present” in green");
    fireEvent.click(toggle);
    expect(within(basics).getByLabelText("End")).toBeEnabled();
  });

  it("[EXP-052] Summary counts to 180 with the 2-line helper and shares the desktop editor's state", () => {
    const { mobile } = setupEditor();
    const summary = within(mobile.getByTestId("experience-mobile-summary"));
    const box = summary.getByLabelText("Shown on the card");
    expect(summary.getByText("24 / 180")).toBeInTheDocument();
    expect(summary.getByText("Keep it to 2 lines.")).toBeInTheDocument();
    fireEvent.change(box, { target: { value: "Short." } });
    expect(summary.getByText("6 / 180")).toBeInTheDocument();
    // One editor state: the desktop Summary field shows the same value.
    expect(
      within(screen.getByTestId("experience-content-card")).getByLabelText("Summary"),
    ).toHaveValue("Short.");
  });

  it("[EXP-052] the remaining desktop cards stay below (OD-93) and the email row is not rendered", () => {
    setupEditor();
    expect(screen.getByTestId("experience-content-card")).toBeInTheDocument();
    expect(screen.getByTestId("experience-sharing-card")).toBeInTheDocument();
    expect(screen.queryByText(/we’ll email you a link/)).toBeNull();
  });

  it("[EXP-052] the action bar shows the dirty count, saves the draft and Discard resets", async () => {
    fetchSpy.mockResolvedValue(json(200, role({ version: 4, hasDraft: true })));
    const { mobile } = setupEditor();
    const bar = mobile.getByTestId("experience-mobile-action-bar");
    expect(within(bar).getByRole("button", { name: "Save draft" })).toBeDisabled();
    fireEvent.change(
      within(mobile.getByTestId("experience-mobile-basics")).getByLabelText("Role"),
      {
        target: { value: "Staff Engineer" },
      },
    );
    expect(bar).toHaveTextContent("Unsaved changes · 1 field");
    fireEvent.click(within(bar).getByRole("button", { name: "Discard" }));
    expect(
      within(mobile.getByTestId("experience-mobile-basics")).getByLabelText("Role"),
    ).toHaveValue("Software Engineer");
    fireEvent.change(
      within(mobile.getByTestId("experience-mobile-basics")).getByLabelText("Role"),
      {
        target: { value: "Staff Engineer" },
      },
    );
    fireEvent.click(within(bar).getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(fetchSpy).toHaveBeenCalled());
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(String(url)).toBe(`/api/admin/experience/${ids[0]}/draft`);
    expect(JSON.parse(String((init as RequestInit).body)).experience.role).toBe("Staff Engineer");
  });

  it("[EXP-052] the app bar eye opens a live role and is disabled for a draft", () => {
    const { unmount } = setupEditor();
    expect(useMobileAppBar.getState()).toMatchObject({
      path: pathname,
      trailing: { href: "/experience/kestrel-labs", external: true, disabled: false },
    });
    unmount();
    expect(useMobileAppBar.getState().trailing).toBeNull();
    setupEditor({ role: role({ status: "draft", publishedAt: null }) });
    expect(useMobileAppBar.getState()).toMatchObject({
      path: pathname,
      trailing: { disabled: true },
    });
  });
});

describe("Mobile gallery (2062:13710)", () => {
  it("[EXP-053] shows the GALLERY · N / 20 label, the Add photos tile, the hint and a 2-column grid", () => {
    const { mobile } = setupEditor({
      role: role({ editing: kestrel({ gallery: [photo(1, "Sprint planning"), photo(2, "")] }) }),
    });
    const gallery = mobile.getByTestId("experience-mobile-gallery");
    expect(mobile.getByText("Gallery · 2 / 20")).toBeInTheDocument();
    const add = within(gallery).getByRole("button", { name: /Add photos/ });
    expect(add).toHaveTextContent("Camera or photo library · up to 5 MB each");
    const input = within(gallery).getByLabelText("Add photos");
    expect(input).toHaveAttribute("accept", "image/*");
    expect(input).toHaveAttribute("multiple");
    expect(gallery).toHaveTextContent(
      "Press and hold a photo to reorder. The first one is the cover.",
    );
    const tiles = within(gallery).getAllByTestId("gallery-item");
    expect(tiles).toHaveLength(2);
    expect(within(tiles[0]!).getByText("Cover")).toBeInTheDocument();
    // Two columns (the Figma 155px tiles at 390; the width itself is checked by the e2e strict layer).
    expect(within(gallery).getByTestId("experience-mobile-gallery-grid").className).toMatch(
      /grid-cols-\[repeat\(2,/,
    );
  });

  it("[EXP-053] a file over 5 MB picked from Add photos becomes an Error tile without uploading", async () => {
    const { mobile } = setupEditor();
    const gallery = mobile.getByTestId("experience-mobile-gallery");
    const big = new File([new Uint8Array(6 * 1024 * 1024)], "big.jpg", { type: "image/jpeg" });
    fireEvent.change(within(gallery).getByLabelText("Add photos"), { target: { files: [big] } });
    expect(await within(gallery).findByTestId("gallery-item-error")).toHaveTextContent("Max 5 MB");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("[EXP-053] tapping a photo opens its actions: Make cover moves it first, Delete removes it", () => {
    const { mobile } = setupEditor({
      role: role({ editing: kestrel({ gallery: [photo(1, "First"), photo(2, "Second")] }) }),
    });
    const gallery = mobile.getByTestId("experience-mobile-gallery");
    fireEvent.click(within(gallery).getByRole("button", { name: "Actions for photo 2" }));
    const sheet = screen.getByRole("dialog", { name: "Photo 2" });
    fireEvent.click(within(sheet).getByRole("button", { name: "Make cover" }));
    const tiles = within(gallery).getAllByTestId("gallery-item");
    expect(tiles[0]).toHaveAccessibleName("Photo 1 of 2, Second");
    fireEvent.click(within(gallery).getByRole("button", { name: "Actions for photo 2" }));
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "Photo 2" })).getByRole("button", {
        name: "Delete",
      }),
    );
    expect(within(gallery).getAllByTestId("gallery-item")).toHaveLength(1);
  });

  it("[EXP-053] photos reorder by keyboard from the tile button; Enter opens the actions", () => {
    const { mobile } = setupEditor({
      role: role({ editing: kestrel({ gallery: [photo(1, "First"), photo(2, "Second")] }) }),
    });
    const gallery = mobile.getByTestId("experience-mobile-gallery");
    const tile = within(gallery).getByRole("button", { name: "Actions for photo 1" });
    expect(tile).toHaveAccessibleDescription(/Space picks it up to reorder/);
    fireEvent.keyDown(tile, { key: " " });
    // Space activates a button on keyup: that must not open the sheet while picking up.
    expect(fireEvent.keyUp(tile, { key: " " })).toBe(false);
    fireEvent.keyDown(tile, { key: "ArrowRight" });
    fireEvent.keyDown(tile, { key: " " });
    expect(within(gallery).getAllByTestId("gallery-item")[0]).toHaveAccessibleName(
      "Photo 1 of 2, Second",
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const first = within(gallery).getByRole("button", { name: "Actions for photo 1" });
    expect(fireEvent.keyDown(first, { key: "Enter" })).toBe(true);
    fireEvent.click(first);
    expect(screen.getByRole("dialog", { name: "Photo 1" })).toBeInTheDocument();
  });

  it("[EXP-053] a long-pressed photo stays in the DOM (hidden) under the Drop here slot, so its touches still reach the grid", () => {
    vi.useFakeTimers();
    const { mobile } = setupEditor({
      role: role({ editing: kestrel({ gallery: [photo(1, "First"), photo(2, "Second")] }) }),
    });
    const gallery = mobile.getByTestId("experience-mobile-gallery");
    const tile = within(gallery).getByRole("button", { name: "Actions for photo 2" });
    fireEvent.pointerDown(tile, { pointerType: "touch", clientX: 40, clientY: 40 });
    act(() => vi.advanceTimersByTime(600));
    expect(within(gallery).getByText("Drop here")).toBeInTheDocument();
    expect(tile.isConnected).toBe(true);
    expect(within(gallery).getByTestId("experience-mobile-gallery-grid")).toContainElement(tile);
    const moved = new Event("touchmove", { bubbles: true, cancelable: true });
    tile.dispatchEvent(moved);
    expect(moved.defaultPrevented).toBe(true);
    fireEvent.pointerUp(window);
    act(() => vi.advanceTimersByTime(1));
  });

  it("[EXP-053] a tile has no hidden hover buttons or caption input on mobile: one button opens the sheet", () => {
    const { mobile } = setupEditor({
      role: role({ editing: kestrel({ gallery: [photo(1, "First"), photo(2, "")] }) }),
    });
    const gallery = mobile.getByTestId("experience-mobile-gallery");
    const tiles = within(gallery).getAllByTestId("gallery-item");
    for (const tile of tiles) {
      expect(within(tile).getAllByRole("button")).toHaveLength(1);
      expect(within(tile).queryByRole("textbox")).not.toBeInTheDocument();
    }
    expect(within(tiles[1]!).getByRole("button")).toHaveAccessibleName("Actions for photo 2");
    expect(tiles[1]).toHaveTextContent("Add a caption…");
    expect(within(gallery).queryByRole("button", { name: /^(Replace|Delete|Reorder) photo/ })).toBe(
      null,
    );
  });

  it("[EXP-053] the photo sheet edits the caption in a 44px field and keeps focus off it on open", () => {
    const { mobile } = setupEditor({
      role: role({ editing: kestrel({ gallery: [photo(1, "First"), photo(2, "")] }) }),
    });
    const gallery = mobile.getByTestId("experience-mobile-gallery");
    fireEvent.click(within(gallery).getByRole("button", { name: "Actions for photo 2" }));
    const sheet = screen.getByRole("dialog", { name: "Photo 2" });
    const field = within(sheet).getByRole("textbox", { name: "Caption" });
    expect(field).not.toHaveFocus();
    expect(within(sheet).getByText("0 / 120")).toBeInTheDocument();
    fireEvent.change(field, { target: { value: "Team offsite" } });
    expect(within(gallery).getAllByTestId("gallery-item")[1]).toHaveAccessibleName(
      "Photo 2 of 2, Team offsite",
    );
    expect(within(sheet).getByText("12 / 120")).toBeInTheDocument();
  });
});

describe("Accessibility", () => {
  it("[EXP-085] the mobile list, the open sheet and the mobile editor have no axe violations", async () => {
    const listView = setupList();
    expect(await axe(listView.container)).toHaveNoViolations();
    fireEvent.click(listView.mobile.getAllByRole("button", { name: /More actions/ })[0]!);
    expect(await axe(document.body)).toHaveNoViolations();
    listView.unmount();
    const editor = setupEditor({
      role: role({ editing: kestrel({ gallery: [photo(1, "First")] }) }),
    });
    expect(await axe(editor.container)).toHaveNoViolations();
  });
});
