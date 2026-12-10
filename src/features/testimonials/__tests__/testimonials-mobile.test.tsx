import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import type { MouseEvent as ReactMouseEvent, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { LeaveDialog, useMobileAppBar, useUnsavedChanges } from "@/features/admin-shell/client";
import { Toaster, toast } from "@/shared/ui/toast";
import { TooltipProvider } from "@/shared/ui/tooltip";
import { TestimonialsAdmin } from "../components/admin/testimonials-admin";
import type { AdminTestimonial, AdminTestimonials } from "../schemas/testimonials";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh, push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/admin/testimonials",
}));
// jsdom applies no CSS: the desktop list (display: none below lg in the browser) is left out here.
vi.mock("../components/admin/testimonial-list", () => ({ TestimonialList: () => null }));

const ids = [
  "00000000-0000-4000-8000-000000000001",
  "00000000-0000-4000-8000-000000000002",
  "00000000-0000-4000-8000-000000000003",
];

const BASE: AdminTestimonial[] = [
  {
    id: ids[0]!,
    quote: "Turned a messy booking flow into something the whole team could reason about.",
    authorName: "Hana Sato",
    authorRole: "Engineering Lead",
    company: "Halcyon",
    initials: "",
    avatarKey: null,
    avatar: null,
    visible: true,
    position: 0,
    version: 3,
    updatedAt: "2026-12-01T12:00:00.000Z",
  },
  {
    id: ids[1]!,
    quote: "Cares about the details users never notice until they are missing.",
    authorName: "Priya Desai",
    authorRole: "",
    company: "",
    initials: "PD",
    avatarKey: null,
    avatar: null,
    visible: false,
    position: 1,
    version: 1,
    updatedAt: "2026-12-01T12:00:00.000Z",
  },
  {
    id: ids[2]!,
    quote: "Reliable, clear in code review, and quick to pick up new tools.",
    authorName: "Pablo Ortiz",
    authorRole: "Product Owner",
    company: "Basketly",
    initials: "PO",
    avatarKey: "uploads/2026/00000000-0000-4000-8000-0000000000e1-w256.webp",
    avatar: {
      url: "https://media.example/uploads/2026/00000000-0000-4000-8000-0000000000e1-w128.webp",
      url2x: "https://media.example/uploads/2026/00000000-0000-4000-8000-0000000000e1-w256.webp",
    },
    visible: true,
    position: 2,
    version: 2,
    updatedAt: "2026-12-01T12:00:00.000Z",
  },
];

const item = (i: number, over: Partial<AdminTestimonial> = {}): AdminTestimonial => ({
  ...BASE[i]!,
  ...over,
});

function list(items = [item(0), item(1), item(2)]): AdminTestimonials {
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

/** Below lg (TST-051): `matchMedia("(min-width: 64rem)")` does not match, so the sheet is the bottom sheet. */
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

function setup(initial: AdminTestimonials = list(), search = "") {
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
  const view = render(<TestimonialsAdmin initial={initial} />, { wrapper });
  return {
    ...view,
    onUrlUpdate,
    mobile: within(screen.getByTestId("testimonials-mobile-list")),
  };
}

const cards = () => screen.getAllByTestId("testimonials-mobile-card");
const liveRegion = () => document.querySelector('[data-slot="testimonials-mobile-live-region"]')!;
const actionBar = (sheet: HTMLElement) =>
  sheet.querySelector<HTMLElement>('[data-slot="mobile-action-bar"]')!;
const originalMatchMedia = window.matchMedia;

describe("Testimonials admin mobile (TST-050, TST-051)", () => {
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

  it("[TST-050] one card per testimonial: avatar handle, name, role line and the Status badge; no ⋯", () => {
    const { mobile } = setup();
    expect(mobile.getByRole("heading", { level: 1, name: "Testimonials" })).toHaveClass("sr-only");
    expect(cards()).toHaveLength(3);
    const [first, second, third] = cards() as [HTMLElement, HTMLElement, HTMLElement];
    expect(
      within(first).getByRole("button", { name: "Edit testimonial from Hana Sato" }),
    ).toBeInTheDocument();
    expect(within(first).getByRole("button", { name: "Reorder Hana Sato" })).toBeInTheDocument();
    expect(first).toHaveTextContent("Engineering Lead · Halcyon");
    expect(first).toHaveTextContent("Published");
    // The initials avatar in the tint of its index (brand, warning, muted), 44px.
    const avatar = first.querySelector<HTMLElement>(
      '[data-slot="testimonials-mobile-card-avatar"]',
    )!;
    expect(avatar).toHaveTextContent("HS");
    expect(avatar.firstElementChild).toHaveClass("size-11", "rounded-full", "bg-brand-muted");
    expect(
      second.querySelector('[data-slot="testimonials-mobile-card-avatar"]')!.firstElementChild,
    ).toHaveClass("size-11", "bg-warning-subtle");
    expect(second.querySelector('[data-slot="testimonials-mobile-card-line"]')).toBeNull();
    expect(second).toHaveTextContent("PD");
    expect(second).toHaveTextContent("Draft");
    // A stored photo shows its -w128 variant.
    expect(third.querySelector("img")).toHaveAttribute("src", BASE[2]!.avatar!.url);
    // The quote is not on the card (the desktop row's column).
    expect(first).not.toHaveTextContent("booking flow");
    expect(within(first).queryByRole("button", { name: /More actions/ })).toBeNull();
    expect(mobile.getByText("Long-press a card to reorder")).toBeInTheDocument();
  });

  it("[TST-050] the card avatar derives initials as the site does: first and last word, whole graphemes", () => {
    setup(
      list([
        item(0, { authorName: "Mary Ann Smith", initials: "" }),
        item(1, { authorName: "রাফি করিম", initials: "" }),
      ]),
    );
    const avatars = cards().map((card) => card.querySelector('[data-slot="avatar"]')!.textContent);
    expect(avatars).toEqual(["MS", "রাক"]);
  });

  it("[TST-050] with one testimonial there is no hint and the handle is aria-disabled", () => {
    const { mobile } = setup(list([item(0)]));
    expect(mobile.queryByText("Long-press a card to reorder")).toBeNull();
    const handle = mobile.getByRole("button", { name: "Reorder Hana Sato" });
    expect(handle).toHaveAttribute("aria-disabled", "true");
    fireEvent.keyDown(handle, { key: " " });
    expect(liveRegion()).toHaveTextContent("");
  });

  it("[TST-050] with no testimonials the card is the empty state whose Add testimonial opens ?edit=new", async () => {
    const user = userEvent.setup();
    const { mobile, onUrlUpdate } = setup(list([]));
    expect(mobile.getByText("No testimonials yet")).toBeInTheDocument();
    expect(mobile.queryByText("Long-press a card to reorder")).toBeNull();
    await user.click(mobile.getByRole("button", { name: "Add testimonial" }));
    expect(await screen.findByRole("dialog", { name: "Add testimonial" })).toBeInTheDocument();
    await waitFor(() =>
      expect(onUrlUpdate.mock.calls.at(-1)![0].searchParams.get("edit")).toBe("new"),
    );
  });

  it("[TST-050] keyboard reorder from the avatar saves the order with the order version", async () => {
    fetchSpy.mockResolvedValue(json(200, { orderVersion: 5 }));
    const { mobile } = setup();
    const handle = mobile.getByRole("button", { name: "Reorder Priya Desai" });
    fireEvent.keyDown(handle, { key: " " });
    fireEvent.keyDown(handle, { key: "ArrowUp" });
    expect(liveRegion()).toHaveTextContent("Priya Desai, position 1 of 3");
    fireEvent.keyDown(handle, { key: " " });
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect([url, (init as RequestInit).method]).toEqual(["/api/admin/testimonials/order", "PUT"]);
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({
      ids: [ids[1], ids[0], ids[2]],
      version: 4,
    });
    expect(cards()[0]).toHaveTextContent("Priya Desai");
  });

  it("[TST-050] at the ends the impossible move is refused and said; the end handles are described", () => {
    const { mobile } = setup();
    const first = mobile.getByRole("button", { name: "Reorder Hana Sato" });
    expect(first).toHaveAccessibleDescription("Can move down only");
    expect(mobile.getByRole("button", { name: "Reorder Pablo Ortiz" })).toHaveAccessibleDescription(
      "Can move up only",
    );
    fireEvent.keyDown(first, { key: " " });
    fireEvent.keyDown(first, { key: "ArrowUp" });
    expect(liveRegion()).toHaveTextContent("Hana Sato is already first, position 1 of 3.");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("[TST-050] a long press lifts the card for dragging and keeps the touch context menu away", () => {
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
    // The click that ends the drop does not open the editor.
    fireEvent.click(
      within(card).getByRole("button", { name: "Edit testimonial from Priya Desai" }),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    act(() => vi.advanceTimersByTime(10));
  });

  it("[TST-050] pressing a card opens its editor (?edit=<id>) as the bottom sheet; closing returns focus to it", async () => {
    const user = userEvent.setup();
    const { mobile, onUrlUpdate } = setup();
    const edit = mobile.getByRole("button", { name: "Edit testimonial from Priya Desai" });
    await user.click(edit);
    const sheet = await screen.findByRole("dialog", { name: "Edit testimonial" });
    expect(sheet).toHaveAttribute("data-layout", "bottom");
    await waitFor(() =>
      expect(onUrlUpdate.mock.calls.at(-1)![0].searchParams.get("edit")).toBe(ids[1]),
    );
    await user.click(within(sheet).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(edit).toHaveFocus());
  });

  it("[TST-050] the app bar + opens ?edit=new in place, and closing returns focus to +", async () => {
    const user = userEvent.setup();
    const { onUrlUpdate } = setup();
    const plus = document.createElement("a");
    plus.href = "/admin/testimonials?edit=new";
    plus.textContent = "Add testimonial";
    document.body.append(plus);
    try {
      expect(useMobileAppBar.getState().path).toBe("/admin/testimonials");
      const onClick = useMobileAppBar.getState().trailing?.onClick;
      const preventDefault = vi.fn();
      act(() =>
        onClick!({
          preventDefault,
          currentTarget: plus,
        } as unknown as ReactMouseEvent<HTMLElement>),
      );
      expect(preventDefault).toHaveBeenCalled();
      const sheet = await screen.findByRole("dialog", { name: "Add testimonial" });
      await waitFor(() =>
        expect(onUrlUpdate.mock.calls.at(-1)![0].searchParams.get("edit")).toBe("new"),
      );
      await user.click(within(sheet).getByRole("button", { name: "Close" }));
      await waitFor(() => expect(plus).toHaveFocus());
    } finally {
      plus.remove();
    }
  });

  it("[TST-051] the editor's footer is the Mobile Action Bar: dirty count, Delete link and Save changes", async () => {
    const user = userEvent.setup();
    fetchSpy.mockResolvedValueOnce(
      json(200, { testimonial: item(0, { authorName: "Hana S.", version: 4 }) }),
    );
    setup(list(), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog", { name: "Edit testimonial" });
    expect(sheet).toHaveAttribute("data-layout", "bottom");
    const bar = actionBar(sheet);
    expect(within(sheet).queryByRole("button", { name: "Cancel" })).toBeNull();
    expect(within(bar).getByRole("button", { name: "Delete" })).toBeEnabled();
    expect(bar).toHaveTextContent("All changes saved");
    const name = within(sheet).getByRole("textbox", { name: "Name" });
    await user.clear(name);
    await user.type(name, "Hana S.");
    expect(bar).toHaveTextContent("Unsaved changes · 1 field");
    await user.click(within(bar).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect([url, (init as RequestInit).method]).toEqual([
      `/api/admin/testimonials/${ids[0]}`,
      "PUT",
    ]);
    expect(JSON.parse(String((init as RequestInit).body)).version).toBe(3);
    expect(cards()[0]).toHaveTextContent("Hana S.");
  });

  it("[TST-051] a new testimonial: Add testimonial is the one button, no Delete, no status yet", async () => {
    setup(list(), "?edit=new");
    const sheet = await screen.findByRole("dialog", { name: "Add testimonial" });
    expect(sheet).toHaveAttribute("data-layout", "bottom");
    const bar = actionBar(sheet);
    expect(within(bar).getByRole("button", { name: "Add testimonial" })).toBeEnabled();
    expect(within(bar).queryByRole("button", { name: "Delete" })).toBeNull();
    expect(bar.querySelector('[data-slot="mobile-action-bar-status"]')).toHaveTextContent("");
  });

  it("[TST-051] the Delete link asks in the delete bottom sheet; Cancel returns focus to it, Delete removes the card", async () => {
    const user = userEvent.setup();
    fetchSpy.mockResolvedValueOnce(json(200, { ok: true, orderVersion: 7 }));
    setup(list(), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog", { name: "Edit testimonial" });
    const del = within(actionBar(sheet)).getByRole("button", { name: "Delete" });
    await user.click(del);
    const confirm = await screen.findByRole("dialog", { name: "Delete this testimonial?" });
    expect(confirm).toHaveAttribute("data-testid", "testimonial-delete-dialog");
    expect(
      confirm.querySelector('[data-slot="testimonial-delete-dialog-grabber"]'),
    ).toBeInTheDocument();
    await user.click(within(confirm).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(del).toHaveFocus());
    await user.click(del);
    await user.click(
      within(await screen.findByRole("dialog", { name: "Delete this testimonial?" })).getByRole(
        "button",
        { name: "Delete" },
      ),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(cards()).toHaveLength(2);
  });

  it("[TST-051] a dirty bottom sheet asks the leave dialog before Close closes it", async () => {
    const user = userEvent.setup();
    setup(list(), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog", { name: "Edit testimonial" });
    await user.type(within(sheet).getByRole("textbox", { name: "Name" }), "!");
    await user.click(within(sheet).getByRole("button", { name: "Close" }));
    expect(await screen.findByText("Leave without saving?")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(screen.getByRole("dialog", { name: "Edit testimonial" })).toBeInTheDocument();
  });

  it("[TST-051] offline: Save and the Delete link are disabled in the action bar", async () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    try {
      setup(list(), `?edit=${ids[0]}`);
      const sheet = await screen.findByRole("dialog", { name: "Edit testimonial" });
      const bar = actionBar(sheet);
      expect(within(bar).getByRole("button", { name: "Save changes" })).toBeDisabled();
      expect(within(bar).getByRole("button", { name: "Delete" })).toBeDisabled();
    } finally {
      online.mockRestore();
    }
  });

  it("[TST-085] axe: the mobile list, the open bottom-sheet editor and the delete sheet", async () => {
    const user = userEvent.setup();
    const { container } = setup();
    expect(await axe(container)).toHaveNoViolations();
    await user.click(screen.getByRole("button", { name: "Edit testimonial from Priya Desai" }));
    const sheet = await screen.findByRole("dialog", { name: "Edit testimonial" });
    expect(await axe(document.body)).toHaveNoViolations();
    await user.click(within(actionBar(sheet)).getByRole("button", { name: "Delete" }));
    await screen.findByRole("dialog", { name: "Delete this testimonial?" });
    expect(await axe(document.body)).toHaveNoViolations();
  });
});
