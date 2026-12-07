import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import type { MouseEvent as ReactMouseEvent, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { LeaveDialog, useMobileAppBar, useUnsavedChanges } from "@/features/admin-shell/client";
import { Toaster, toast } from "@/shared/ui/toast";
import { TooltipProvider } from "@/shared/ui/tooltip";
import { EducationAdmin } from "../components/admin/education-admin";
import type { AdminEducation, AdminEducationList } from "../schemas/education";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh, push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/admin/education",
}));
// jsdom applies no CSS: the desktop rows (display: none below lg in the browser) are left out here.
vi.mock("../components/admin/education-list", () => ({ EducationList: () => null }));

const ids = [
  "00000000-0000-4000-8000-000000000001",
  "00000000-0000-4000-8000-000000000002",
  "00000000-0000-4000-8000-000000000003",
];

function entry(i: number, over: Partial<AdminEducation> = {}): AdminEducation {
  const common = {
    logoKey: null,
    logo: null,
    updatedAt: "2026-12-01T12:00:00.000Z",
  };
  const base: AdminEducation[] = [
    {
      ...common,
      id: ids[0]!,
      type: "degree",
      degree: "BSc in Computer Science and Engineering",
      institution: "Westbrook Institute of Technology",
      location: "Lisbon, Portugal",
      startYear: 2019,
      endYear: 2023,
      result: "CGPA 3.50 / 4.00",
      visible: true,
      position: 0,
      version: 3,
    },
    {
      ...common,
      id: ids[1]!,
      type: "course",
      degree: "Advanced React",
      institution: "Frontend Masters",
      location: "",
      startYear: 2024,
      endYear: null,
      result: "",
      visible: false,
      position: 1,
      version: 1,
    },
    {
      ...common,
      id: ids[2]!,
      type: "certificate",
      degree: "AWS Cloud Practitioner",
      institution: "Amazon Web Services",
      location: "Online",
      startYear: 2022,
      endYear: 2022,
      result: "",
      visible: true,
      position: 2,
      version: 2,
    },
  ];
  return { ...base[i]!, ...over };
}

function list(items = [entry(0), entry(1), entry(2)]): AdminEducationList {
  return {
    items,
    orderVersion: 4,
    storageConfigured: true,
    storagePublicBaseUrl: "https://media.example",
  };
}

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/** Below lg (EDU-051): `matchMedia("(min-width: 64rem)")` does not match, so the sheet is the bottom sheet. */
function mockMobile() {
  window.matchMedia = vi.fn((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

function setup(initial: AdminEducationList = list(), search = "") {
  const onUrlUpdate = vi.fn();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <NuqsTestingAdapter searchParams={search} onUrlUpdate={onUrlUpdate} hasMemory>
      <TooltipProvider>
        {children}
        <LeaveDialog />
        <Toaster />
      </TooltipProvider>
    </NuqsTestingAdapter>
  );
  const view = render(<EducationAdmin initial={initial} />, { wrapper });
  return { ...view, onUrlUpdate, mobile: within(screen.getByTestId("education-mobile-list")) };
}

const cards = () => screen.getAllByTestId("education-mobile-card");
const liveRegion = () => document.querySelector('[data-slot="education-mobile-live-region"]')!;
const originalMatchMedia = window.matchMedia;

describe("Education admin mobile (EDU-050, EDU-051)", () => {
  let fetchSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    mockMobile();
    refresh.mockClear();
    act(() => toast.dismissAll());
    act(() => useUnsavedChanges.getState().reset());
    act(() => useMobileAppBar.getState().clearTrailing());
    fetchSpy = vi.spyOn(globalThis, "fetch");
  });
  afterEach(() => {
    fetchSpy.mockRestore();
    window.matchMedia = originalMatchMedia;
    vi.useRealTimers();
  });

  it("[EDU-050] one card per entry: icon tile handle, degree, Institution · years and the Status badge", () => {
    const { mobile } = setup();
    expect(mobile.getByRole("heading", { level: 1, name: "Education" })).toHaveClass("sr-only");
    expect(cards()).toHaveLength(3);
    const first = cards()[0]!;
    expect(
      within(first).getByRole("button", { name: "Edit BSc in Computer Science and Engineering" }),
    ).toBeInTheDocument();
    expect(first).toHaveTextContent("Westbrook Institute of Technology · 2019 – 2023");
    expect(first).toHaveTextContent("Published");
    expect(
      within(first).getByRole("button", {
        name: "Reorder BSc in Computer Science and Engineering",
      }),
    ).toBeInTheDocument();
    expect(cards()[1]).toHaveTextContent("Frontend Masters · 2024 – Present");
    expect(cards()[1]).toHaveTextContent("Draft");
    expect(within(first).queryByRole("button", { name: /More actions/ })).toBeNull();
    expect(mobile.getByText("Long-press a card to reorder")).toBeInTheDocument();
  });

  it("[EDU-050] with one entry there is no hint and the handle is aria-disabled", () => {
    const { mobile } = setup(list([entry(0)]));
    expect(mobile.queryByText("Long-press a card to reorder")).toBeNull();
    const handle = mobile.getByRole("button", {
      name: "Reorder BSc in Computer Science and Engineering",
    });
    expect(handle).toHaveAttribute("aria-disabled", "true");
    fireEvent.keyDown(handle, { key: " " });
    expect(liveRegion()).toHaveTextContent("");
  });

  it("[EDU-050] with no entries the card is the empty state whose Add education opens ?edit=new", async () => {
    const user = userEvent.setup();
    const { mobile, onUrlUpdate } = setup(list([]));
    expect(mobile.getByText("No education yet")).toBeInTheDocument();
    await user.click(mobile.getByRole("button", { name: "Add education" }));
    expect(await screen.findByRole("dialog", { name: "Add education" })).toBeInTheDocument();
    await waitFor(() =>
      expect(onUrlUpdate.mock.calls.at(-1)![0].searchParams.get("edit")).toBe("new"),
    );
  });

  it("[EDU-050] keyboard reorder from the icon tile saves the order with the order version", async () => {
    fetchSpy.mockResolvedValue(json(200, { orderVersion: 5 }));
    const { mobile } = setup();
    const handle = mobile.getByRole("button", { name: "Reorder Advanced React" });
    fireEvent.keyDown(handle, { key: " " });
    fireEvent.keyDown(handle, { key: "ArrowUp" });
    expect(liveRegion()).toHaveTextContent("Advanced React, position 1 of 3");
    fireEvent.keyDown(handle, { key: " " });
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
    expect(JSON.parse(String((fetchSpy.mock.calls[0]![1] as RequestInit).body))).toEqual({
      ids: [ids[1], ids[0], ids[2]],
      version: 4,
    });
    expect(cards()[0]).toHaveTextContent("Advanced React");
  });

  it("[EDU-050] at the ends the impossible move is refused and said; the end handles are described", () => {
    const { mobile } = setup();
    const first = mobile.getByRole("button", {
      name: "Reorder BSc in Computer Science and Engineering",
    });
    expect(first).toHaveAccessibleDescription("Can move down only");
    expect(
      mobile.getByRole("button", { name: "Reorder AWS Cloud Practitioner" }),
    ).toHaveAccessibleDescription("Can move up only");
    fireEvent.keyDown(first, { key: " " });
    fireEvent.keyDown(first, { key: "ArrowUp" });
    expect(liveRegion()).toHaveTextContent(
      "BSc in Computer Science and Engineering is already first, position 1 of 3.",
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("[EDU-050] a long press lifts the card for dragging and keeps the touch context menu away", () => {
    vi.useFakeTimers();
    setup();
    const card = cards()[1]!;
    fireEvent.pointerDown(card, { pointerType: "touch", button: 0, clientX: 100, clientY: 100 });
    act(() => vi.advanceTimersByTime(520));
    expect(card).toHaveAttribute("data-moving", "true");
    const menu = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
    fireEvent(card, menu);
    expect(menu.defaultPrevented).toBe(true);
    fireEvent.pointerUp(window);
    expect(card).not.toHaveAttribute("data-moving");
    // The click that ends the drop is swallowed (the card's editor must not open from the drop), for one tick only.
    fireEvent.click(within(card).getByRole("button", { name: "Edit Advanced React" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    act(() => vi.advanceTimersByTime(10));
  });

  it("[EDU-050] pressing a card opens its editor (?edit=<id>) as the bottom sheet; closing returns focus to it", async () => {
    const user = userEvent.setup();
    const { mobile, onUrlUpdate } = setup();
    const edit = mobile.getByRole("button", { name: "Edit Advanced React" });
    await user.click(edit);
    const sheet = await screen.findByRole("dialog", { name: "Edit education" });
    expect(sheet).toHaveAttribute("data-layout", "bottom");
    await waitFor(() =>
      expect(onUrlUpdate.mock.calls.at(-1)![0].searchParams.get("edit")).toBe(ids[1]),
    );
    await user.click(within(sheet).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(edit).toHaveFocus());
  });

  it("[EDU-050] the app bar + opens ?edit=new in place, and closing returns focus to +", async () => {
    const user = userEvent.setup();
    const { onUrlUpdate } = setup();
    const plus = document.createElement("a");
    plus.href = "/admin/education?edit=new";
    plus.textContent = "Add education";
    document.body.append(plus);
    try {
      const onClick = useMobileAppBar.getState().trailing?.onClick;
      expect(useMobileAppBar.getState().path).toBe("/admin/education");
      const preventDefault = vi.fn();
      act(() =>
        onClick!({
          preventDefault,
          currentTarget: plus,
        } as unknown as ReactMouseEvent<HTMLElement>),
      );
      expect(preventDefault).toHaveBeenCalled();
      const sheet = await screen.findByRole("dialog", { name: "Add education" });
      await waitFor(() =>
        expect(onUrlUpdate.mock.calls.at(-1)![0].searchParams.get("edit")).toBe("new"),
      );
      await user.click(within(sheet).getByRole("button", { name: "Close" }));
      await waitFor(() => expect(plus).toHaveFocus());
    } finally {
      plus.remove();
    }
  });

  it("[EDU-051] the editor's footer is the Mobile Action Bar: dirty count, Delete link and Save changes", async () => {
    const user = userEvent.setup();
    fetchSpy.mockResolvedValueOnce(
      json(200, { entry: entry(0, { degree: "BSc (Hons)", version: 4 }) }),
    );
    setup(list(), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog", { name: "Edit education" });
    expect(sheet).toHaveAttribute("data-layout", "bottom");
    const bar = sheet.querySelector<HTMLElement>('[data-slot="mobile-action-bar"]')!;
    expect(bar).toBeInTheDocument();
    expect(within(sheet).queryByRole("button", { name: "Cancel" })).toBeNull();
    expect(within(bar).getByRole("button", { name: "Delete" })).toBeEnabled();
    expect(bar).toHaveTextContent("All changes saved");
    const degree = within(sheet).getByRole("textbox", { name: "Degree" });
    await user.clear(degree);
    await user.type(degree, "BSc (Hons)");
    expect(bar).toHaveTextContent("Unsaved changes · 1 field");
    await user.click(within(bar).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect([url, (init as RequestInit).method]).toEqual([`/api/admin/education/${ids[0]}`, "PUT"]);
    expect(JSON.parse(String((init as RequestInit).body)).version).toBe(3);
    expect(cards()[0]).toHaveTextContent("BSc (Hons)");
  });

  it("[EDU-051] the Delete link asks in the destructive dialog, then deletes the entry", async () => {
    const user = userEvent.setup();
    fetchSpy.mockResolvedValueOnce(json(200, { ok: true, orderVersion: 7 }));
    setup(list(), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog", { name: "Edit education" });
    expect(sheet).toHaveAttribute("data-layout", "bottom");
    const bar = sheet.querySelector<HTMLElement>('[data-slot="mobile-action-bar"]')!;
    await user.click(within(bar).getByRole("button", { name: "Delete" }));
    const confirm = await screen.findByRole("dialog", { name: "Delete this entry?" });
    await user.click(within(confirm).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(cards()).toHaveLength(2);
  });

  it("[EDU-051] Cancel in the delete confirm returns focus to the Delete link; after a delete focus goes to the app bar +", async () => {
    const user = userEvent.setup();
    fetchSpy.mockResolvedValueOnce(json(200, { ok: true, orderVersion: 7 }));
    const plus = document.createElement("a");
    plus.href = "/admin/education?edit=new";
    plus.dataset.slot = "mobile-app-bar-trailing";
    plus.textContent = "Add education";
    document.body.append(plus);
    try {
      setup(list(), `?edit=${ids[0]}`);
      const sheet = await screen.findByRole("dialog", { name: "Edit education" });
      expect(sheet).toHaveAttribute("data-layout", "bottom");
      const bar = sheet.querySelector<HTMLElement>('[data-slot="mobile-action-bar"]')!;
      const del = within(bar).getByRole("button", { name: "Delete" });
      await user.click(del);
      const confirm = await screen.findByRole("dialog", { name: "Delete this entry?" });
      await user.click(within(confirm).getByRole("button", { name: "Cancel" }));
      await waitFor(() => expect(del).toHaveFocus());
      await user.click(del);
      await user.click(
        within(await screen.findByRole("dialog", { name: "Delete this entry?" })).getByRole(
          "button",
          { name: "Delete" },
        ),
      );
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      await waitFor(() => expect(plus).toHaveFocus());
    } finally {
      plus.remove();
    }
  });

  it("[EDU-051] Cancel returns focus to the Delete link also when the tap did not focus it (Safari)", async () => {
    const user = userEvent.setup();
    setup(list(), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog", { name: "Edit education" });
    const bar = sheet.querySelector<HTMLElement>('[data-slot="mobile-action-bar"]')!;
    const del = within(bar).getByRole("button", { name: "Delete" });
    // Safari does not focus a tapped button: the active element stays `body` while the click runs.
    (document.activeElement as HTMLElement | null)?.blur();
    expect(document.activeElement).toBe(document.body);
    fireEvent.click(del);
    const confirm = await screen.findByRole("dialog", { name: "Delete this entry?" });
    await user.click(within(confirm).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(del).toHaveFocus());
  });

  it("[EDU-051] a new entry: Add education is the one button, no Delete, no status yet", async () => {
    setup(list(), "?edit=new");
    const sheet = await screen.findByRole("dialog", { name: "Add education" });
    expect(sheet).toHaveAttribute("data-layout", "bottom");
    const bar = sheet.querySelector<HTMLElement>('[data-slot="mobile-action-bar"]')!;
    expect(within(bar).getByRole("button", { name: "Add education" })).toBeEnabled();
    expect(within(bar).queryByRole("button", { name: "Delete" })).toBeNull();
    expect(bar.querySelector('[data-slot="mobile-action-bar-status"]')).toHaveTextContent("");
  });

  it("[EDU-051] a dirty bottom sheet asks the leave dialog before Close closes it", async () => {
    const user = userEvent.setup();
    setup(list(), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog", { name: "Edit education" });
    expect(sheet).toHaveAttribute("data-layout", "bottom");
    await user.type(within(sheet).getByRole("textbox", { name: "Degree" }), "!");
    await user.click(within(sheet).getByRole("button", { name: "Close" }));
    expect(await screen.findByText("Leave without saving?")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(screen.getByRole("dialog", { name: "Edit education" })).toBeInTheDocument();
  });

  it("[EDU-051] offline: Save and the Delete link are disabled in the action bar", async () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    try {
      setup(list(), `?edit=${ids[0]}`);
      const sheet = await screen.findByRole("dialog", { name: "Edit education" });
      expect(sheet).toHaveAttribute("data-layout", "bottom");
      const bar = sheet.querySelector<HTMLElement>('[data-slot="mobile-action-bar"]')!;
      expect(within(bar).getByRole("button", { name: "Save changes" })).toBeDisabled();
      expect(within(bar).getByRole("button", { name: "Delete" })).toBeDisabled();
    } finally {
      online.mockRestore();
    }
  });

  it("[EDU-085] axe: the mobile list and the open bottom-sheet editor", async () => {
    const { container } = setup();
    expect(await axe(container)).toHaveNoViolations();
    await userEvent.click(screen.getByRole("button", { name: "Edit Advanced React" }));
    await screen.findByRole("dialog", { name: "Edit education" });
    expect(await axe(document.body)).toHaveNoViolations();
  });
});
