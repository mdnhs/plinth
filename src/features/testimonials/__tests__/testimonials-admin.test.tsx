import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { LeaveDialog, useUnsavedChanges } from "@/features/admin-shell/client";
import type { UploadDeps } from "@/features/content-editor/client";
import { Toaster, toast } from "@/shared/ui/toast";
import { TooltipProvider } from "@/shared/ui/tooltip";
import { TestimonialsAdmin } from "../components/admin/testimonials-admin";
import type { AdminTestimonial, AdminTestimonials } from "../schemas/testimonials";

const refresh = vi.fn();
const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh, push, replace: vi.fn() }),
  usePathname: () => "/admin/testimonials",
}));
// jsdom applies no CSS: the mobile cards (display: none from lg in the browser) are left out here.
vi.mock("../components/admin/mobile-testimonials", () => ({ MobileTestimonialsList: () => null }));

const ids = [
  "00000000-0000-4000-8000-000000000001",
  "00000000-0000-4000-8000-000000000002",
  "00000000-0000-4000-8000-000000000003",
];

const BASE: AdminTestimonial[] = [
  {
    id: ids[0]!,
    quote:
      "Alex turned a messy booking flow into something our whole team could reason about. Reviews got faster and bugs got rarer.",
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
    quote: "He cares about the details users never notice until they’re missing.",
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

function list(items = [item(0), item(1), item(2)], over: Partial<AdminTestimonials> = {}) {
  return {
    items,
    orderVersion: 4,
    storageConfigured: true,
    storagePublicBaseUrl: "https://media.example",
    ...over,
  } satisfies AdminTestimonials;
}

function setup(initial: AdminTestimonials = list(), search = "", uploadDeps?: UploadDeps) {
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
  const view = render(<TestimonialsAdmin initial={initial} uploadDeps={uploadDeps} />, {
    wrapper,
  });
  return { ...view, onUrlUpdate };
}

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const rows = () => [...document.querySelectorAll<HTMLElement>('[data-slot="testimonial-row"]')];
const handle = (name: string) => screen.getByRole("button", { name: `Reorder ${name}` });
const liveRegion = () => document.querySelector('[data-slot="testimonials-live-region"]')!;
const body = (call: unknown[]) => JSON.parse(String((call[1] as RequestInit).body));

describe("TestimonialsAdmin (/admin/testimonials)", () => {
  let fetchSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    refresh.mockClear();
    act(() => toast.dismissAll());
    act(() => useUnsavedChanges.getState().reset());
    fetchSpy = vi.spyOn(globalThis, "fetch");
  });
  afterEach(() => fetchSpy.mockRestore());

  it("[TST-030] renders the header and one row per testimonial with avatar, name, role line, quote, status and Edit", () => {
    setup();
    expect(screen.getByRole("heading", { level: 1, name: "Testimonials" })).toBeInTheDocument();
    expect(
      screen.getByText(
        "Quotes from teammates and clients. Short entries edit in a side panel — no page change.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add testimonial" })).toBeInTheDocument();
    expect(rows()).toHaveLength(3);
    const [first, second, third] = rows() as [HTMLElement, HTMLElement, HTMLElement];
    expect(first.querySelector('[data-slot="testimonial-row-name"]')).toHaveTextContent(
      "Hana Sato",
    );
    expect(first.querySelector('[data-slot="testimonial-row-role"]')).toHaveTextContent(
      "Engineering Lead · Halcyon",
    );
    expect(first.querySelector('[data-slot="testimonial-row-quote"]')).toHaveTextContent(
      BASE[0]!.quote,
    );
    expect(first.querySelector('[data-slot="testimonial-row-quote"]')).toHaveClass("truncate");
    expect(first).toHaveTextContent("Published");
    // The initials avatar in the tint of its display index (TST-009).
    const avatar = first.querySelector('[data-slot="avatar"]')!;
    expect(avatar).toHaveTextContent("HS");
    expect(avatar).toHaveClass("size-10", "bg-brand-muted");
    expect(second.querySelector('[data-slot="avatar"]')).toHaveClass("bg-warning-subtle");
    // An empty role line is left out (the name then centred on the avatar).
    expect(second.querySelector('[data-slot="testimonial-row-role"]')).toBeNull();
    expect(second).toHaveTextContent("Draft");
    // A photo is the -w128 variant.
    expect(third.querySelector('[data-slot="logo-tile"]')).toHaveClass("size-10", "rounded-full");
    expect(third.querySelector('[data-slot="logo-tile"] img')!.getAttribute("src")).toMatch(
      /-w128\.webp$/,
    );
    expect(
      within(first).getByRole("button", { name: "Edit testimonial from Hana Sato" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("[TST-032] with no testimonials the card is the empty state with Add testimonial", () => {
    setup(list([]));
    expect(screen.getByText("No testimonials yet")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Add a quote from a teammate or client. It appears in the Testimonials section of your homepage.",
      ),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Add testimonial" })).toHaveLength(2);
  });

  it("[TST-031] keyboard reorder announces the position and saves the order with the order version", async () => {
    fetchSpy.mockResolvedValue(json(200, { orderVersion: 5 }));
    setup();
    fireEvent.keyDown(handle("Priya Desai"), { key: " " });
    fireEvent.keyDown(handle("Priya Desai"), { key: "ArrowUp" });
    expect(liveRegion()).toHaveTextContent("Priya Desai, position 1 of 3");
    fireEvent.keyDown(handle("Priya Desai"), { key: " " });
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
    expect(fetchSpy.mock.calls[0]![0]).toBe("/api/admin/testimonials/order");
    expect(body(fetchSpy.mock.calls[0]!)).toEqual({ ids: [ids[1], ids[0], ids[2]], version: 4 });
    expect(rows()[0]).toHaveTextContent("Priya Desai");
  });

  it("[TST-031] at the list ends the impossible move is refused, said, and the end handles are described", () => {
    setup();
    expect(handle("Hana Sato")).toHaveAccessibleDescription("Can move down only");
    expect(handle("Pablo Ortiz")).toHaveAccessibleDescription("Can move up only");
    expect(handle("Priya Desai")).toHaveAccessibleDescription("");
    fireEvent.keyDown(handle("Hana Sato"), { key: " " });
    fireEvent.keyDown(handle("Hana Sato"), { key: "ArrowUp" });
    expect(liveRegion()).toHaveTextContent("Hana Sato is already first, position 1 of 3.");
    fireEvent.keyDown(handle("Hana Sato"), { key: "Escape" });
    fireEvent.keyDown(handle("Pablo Ortiz"), { key: " " });
    fireEvent.keyDown(handle("Pablo Ortiz"), { key: "ArrowDown" });
    expect(liveRegion()).toHaveTextContent("Pablo Ortiz is already last, position 3 of 3.");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("[TST-031] with one testimonial the handle is aria-disabled and does nothing", () => {
    setup(list([item(0)]));
    const only = handle("Hana Sato");
    expect(only).toHaveAttribute("aria-disabled", "true");
    fireEvent.keyDown(only, { key: " " });
    expect(only).toHaveAttribute("aria-pressed", "false");
  });

  it("[TST-031] a failed order save reverts the list and drops the save queued behind it", async () => {
    let first!: (r: Response) => void;
    fetchSpy
      .mockImplementationOnce(() => new Promise<Response>((r) => (first = r)))
      .mockResolvedValue(json(200, { orderVersion: 6 }));
    setup();
    const h = () => handle("Pablo Ortiz");
    for (const key of [" ", "ArrowUp", " ", " ", "ArrowUp", " "]) fireEvent.keyDown(h(), { key });
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
    await act(async () => first(json(500, { error: { code: "internal", message: "boom" } })));
    expect(await screen.findByText("Couldn't save changes")).toBeInTheDocument();
    expect(rows()[2]).toHaveTextContent("Pablo Ortiz");
    await new Promise((r) => setTimeout(r, 20));
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("[TST-031] a failed order save reverts the order but keeps a testimonial created meanwhile", async () => {
    const user = userEvent.setup();
    let finish!: (r: Response) => void;
    const created = item(0, {
      id: "00000000-0000-4000-8000-0000000000aa",
      authorName: "Rafi Karim",
      quote: "Great to work with.",
      version: 1,
    });
    fetchSpy
      .mockImplementationOnce(() => new Promise<Response>((r) => (finish = r)))
      .mockResolvedValueOnce(json(201, { testimonial: created, orderVersion: 8 }));
    setup();
    fireEvent.keyDown(handle("Pablo Ortiz"), { key: " " });
    fireEvent.keyDown(handle("Pablo Ortiz"), { key: "ArrowUp" });
    fireEvent.keyDown(handle("Pablo Ortiz"), { key: " " });
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
    await user.click(screen.getByRole("button", { name: "Add testimonial" }));
    const sheet = await screen.findByRole("dialog", { name: "Add testimonial" });
    await user.type(within(sheet).getByLabelText("Quote"), "Great to work with.");
    await user.type(within(sheet).getByLabelText("Name"), "Rafi Karim");
    await user.click(within(sheet).getByRole("button", { name: "Add testimonial" }));
    await waitFor(() => expect(rows()).toHaveLength(4));
    await act(async () => finish(json(500, { error: { code: "internal", message: "boom" } })));
    expect(await screen.findByText("Couldn't save changes")).toBeInTheDocument();
    expect(
      rows().map((r) => r.querySelector('[data-slot="testimonial-row-name"]')!.textContent),
    ).toEqual(["Rafi Karim", "Hana Sato", "Priya Desai", "Pablo Ortiz"]);
  });

  it("[TST-031] a 409 on the order reloads the list with the conflict toast", async () => {
    fetchSpy
      .mockResolvedValueOnce(json(409, { error: { code: "version_conflict", message: "stale" } }))
      .mockResolvedValueOnce(json(200, list([item(2), item(0), item(1)], { orderVersion: 9 })));
    setup();
    fireEvent.keyDown(handle("Priya Desai"), { key: " " });
    fireEvent.keyDown(handle("Priya Desai"), { key: "ArrowUp" });
    fireEvent.keyDown(handle("Priya Desai"), { key: " " });
    expect(
      await screen.findByText("The list order changed in another tab. Reload to see the latest."),
    ).toBeInTheDocument();
    await waitFor(() => expect(rows()[0]).toHaveTextContent("Pablo Ortiz"));
  });

  it("[TST-031] a 409 order_mismatch (a create or delete in another tab) also reloads the list", async () => {
    fetchSpy
      .mockResolvedValueOnce(
        json(409, { error: { code: "order_mismatch", message: "The testimonials changed" } }),
      )
      .mockResolvedValueOnce(json(200, list([item(2), item(0)], { orderVersion: 9 })));
    setup();
    fireEvent.keyDown(handle("Priya Desai"), { key: " " });
    fireEvent.keyDown(handle("Priya Desai"), { key: "ArrowUp" });
    fireEvent.keyDown(handle("Priya Desai"), { key: " " });
    expect(
      await screen.findByText("The list order changed in another tab. Reload to see the latest."),
    ).toBeInTheDocument();
    // The fresh list (the other tab deleted Priya Desai) replaces the reverted one.
    await waitFor(() => expect(rows()).toHaveLength(2));
    expect(rows()[0]).toHaveTextContent("Pablo Ortiz");
  });

  it("[TST-030] the row avatar derives initials as the site does: first and last word, whole graphemes", () => {
    setup(
      list([
        item(0, { authorName: "Mary Ann Smith", initials: "" }),
        item(1, { authorName: "রাফি করিম", initials: "" }),
      ]),
    );
    const avatars = [
      ...document.querySelectorAll('[data-slot="testimonial-row-avatar"] [data-slot="avatar"]'),
    ];
    expect(avatars.map((a) => a.textContent)).toEqual(["MS", "রাক"]);
  });

  it("[TST-031] the client keeps the highest order version it has seen (a stale refresh is ignored)", async () => {
    fetchSpy.mockResolvedValue(json(200, { orderVersion: 7 }));
    const { rerender } = setup();
    fireEvent.keyDown(handle("Priya Desai"), { key: " " });
    fireEvent.keyDown(handle("Priya Desai"), { key: "ArrowUp" });
    fireEvent.keyDown(handle("Priya Desai"), { key: " " });
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(rows()[0]).toHaveTextContent("Priya Desai"));
    rerender(<TestimonialsAdmin initial={list()} />);
    expect(rows()[0]).toHaveTextContent("Priya Desai");
    fireEvent.keyDown(handle("Pablo Ortiz"), { key: " " });
    fireEvent.keyDown(handle("Pablo Ortiz"), { key: "ArrowUp" });
    fireEvent.keyDown(handle("Pablo Ortiz"), { key: " " });
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(2));
    expect(body(fetchSpy.mock.calls[1]!).version).toBe(7);
  });

  it("[TST-033] Edit opens the sheet as ?edit=<id> (pushed) and Add testimonial as ?edit=new", async () => {
    const user = userEvent.setup();
    const { onUrlUpdate } = setup();
    await user.click(screen.getByRole("button", { name: "Edit testimonial from Hana Sato" }));
    const sheet = await screen.findByRole("dialog", { name: "Edit testimonial" });
    expect(sheet).toHaveAccessibleDescription("Changes publish when you click Save.");
    await waitFor(() =>
      expect(onUrlUpdate.mock.calls.at(-1)![0].queryString).toBe(`?edit=${ids[0]}`),
    );
    expect(onUrlUpdate.mock.calls.at(-1)![0].options.history).toBe("push");
    expect(within(sheet).getByLabelText("Name")).toHaveValue("Hana Sato");
    await user.click(within(sheet).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await user.click(screen.getByRole("button", { name: "Add testimonial" }));
    const added = await screen.findByRole("dialog", { name: "Add testimonial" });
    expect(within(added).queryByRole("button", { name: "Delete" })).toBeNull();
    expect(within(added).getByRole("button", { name: "Add testimonial" })).toBeInTheDocument();
    expect(within(added).getByRole("switch", { name: "Show on site" })).toBeChecked();
    await waitFor(() => expect(onUrlUpdate.mock.calls.at(-1)![0].queryString).toBe("?edit=new"));
  });

  it("[TST-033] an unknown id toasts 'This testimonial no longer exists' and closes", async () => {
    const { onUrlUpdate } = setup(list(), "?edit=00000000-0000-4000-8000-00000000ffff");
    expect(await screen.findByText("This testimonial no longer exists")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(onUrlUpdate.mock.calls.at(-1)![0].queryString).toBe(""));
  });

  it("[TST-033] closing returns focus to the Edit button that opened the sheet", async () => {
    const user = userEvent.setup();
    setup();
    const edit = screen.getByRole("button", { name: "Edit testimonial from Priya Desai" });
    await user.click(edit);
    await user.click(await screen.findByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(edit).toHaveFocus());
  });

  it("[TST-034] the sheet holds the fields with their helpers, the counter and the derived initials placeholder", async () => {
    setup(list(), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog", { name: "Edit testimonial" });
    const quote = within(sheet).getByLabelText("Quote");
    expect(quote.tagName).toBe("TEXTAREA");
    expect(quote).toHaveAttribute("rows", "4");
    expect(quote).toHaveAccessibleDescription(
      expect.stringContaining("Two or three sentences read best. The site adds the quote marks."),
    );
    expect(sheet.querySelector('[data-slot="textarea-counter"]')).toHaveTextContent(
      `${[...BASE[0]!.quote].length} / 400`,
    );
    expect(within(sheet).getByLabelText("Role")).toHaveAttribute(
      "placeholder",
      "e.g. Engineering Lead",
    );
    expect(within(sheet).getByLabelText("Company")).toHaveAttribute("placeholder", "e.g. Halcyon");
    const initials = within(sheet).getByLabelText("Initials");
    expect(initials).toHaveAttribute("placeholder", "HS");
    expect(initials).toHaveAccessibleDescription(
      "Shown when there is no photo. Up to 3 characters.",
    );
    expect(within(sheet).getByRole("switch", { name: "Show on site" })).toHaveAccessibleDescription(
      "Hidden testimonials stay here as drafts.",
    );
    const photo = within(sheet).getByTestId("testimonial-photo-row");
    expect(photo).toHaveTextContent("No photo yet");
    expect(photo).toHaveTextContent("JPG, PNG or WebP, at least 80 × 80 px. Cropped to a circle.");
    expect(within(photo).getByRole("button", { name: "Upload" })).toBeInTheDocument();
    expect(photo.querySelector('input[type="file"]')).toHaveAttribute(
      "accept",
      "image/png,image/jpeg,image/webp",
    );
    // The initials Avatar (48) stands in for the photo, hidden from assistive technology.
    expect(photo.querySelector('[data-slot="avatar"]')).toHaveTextContent("HS");
    expect(within(sheet).getByRole("button", { name: "Save changes" })).toBeInTheDocument();
    expect(within(sheet).getByRole("button", { name: "Delete" })).toBeInTheDocument();
  });

  it("[TST-034] the photo row's initials avatar equals the Initials placeholder (first and last word)", async () => {
    setup(list([item(0, { authorName: "Mary Ann Smith", initials: "" })]), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog", { name: "Edit testimonial" });
    expect(within(sheet).getByLabelText("Initials")).toHaveAttribute("placeholder", "MS");
    expect(
      sheet.querySelector('[data-slot="testimonial-photo-initials"] [data-slot="avatar"]'),
    ).toHaveTextContent("MS");
  });

  it("[TST-034] the quote counter follows the typed text and the limit error shows past 400", async () => {
    const user = userEvent.setup();
    setup(list(), "?edit=new");
    const sheet = await screen.findByRole("dialog", { name: "Add testimonial" });
    const quote = within(sheet).getByLabelText("Quote");
    fireEvent.change(quote, { target: { value: "a".repeat(401) } });
    expect(sheet.querySelector('[data-slot="textarea-counter"]')).toHaveTextContent("401 / 400");
    fireEvent.blur(quote);
    expect(quote).toHaveAttribute("aria-invalid", "true");
    // The counter and the error both describe the field (TST-085).
    expect(quote).toHaveAccessibleDescription(
      "401 of 400 characters Keep the quote under 400 characters",
    );
    await user.clear(quote);
    await user.type(quote, "Short");
    expect(sheet.querySelector('[data-slot="textarea-counter"]')).toHaveTextContent("5 / 400");
  });

  it("[TST-085] the quote counter is announced politely only from 360 and at the limit", async () => {
    setup(list(), "?edit=new");
    const sheet = await screen.findByRole("dialog", { name: "Add testimonial" });
    const live = sheet.querySelector('[data-slot="testimonial-quote-live"]')!;
    expect(live).toHaveAttribute("aria-live", "polite");
    const quote = within(sheet).getByLabelText("Quote");
    fireEvent.change(quote, { target: { value: "a".repeat(359) } });
    expect(live).toHaveTextContent("");
    fireEvent.change(quote, { target: { value: "a".repeat(360) } });
    expect(live).toHaveTextContent("Quote: nearly at the 400 character limit.");
    fireEvent.change(quote, { target: { value: "a".repeat(400) } });
    expect(live).toHaveTextContent("Quote: 400 of 400 characters, the limit.");
  });

  it("[TST-036] Save sends { testimonial, version }, updates the row, toasts 'Testimonial saved' and closes", async () => {
    const user = userEvent.setup();
    fetchSpy.mockResolvedValue(
      json(200, { testimonial: item(0, { authorName: "Hana S.", version: 4 }) }),
    );
    setup(list(), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog", { name: "Edit testimonial" });
    await user.clear(within(sheet).getByLabelText("Name"));
    await user.type(within(sheet).getByLabelText("Name"), "Hana S.");
    await user.click(within(sheet).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe(`/api/admin/testimonials/${ids[0]}`);
    expect((init as RequestInit).method).toBe("PUT");
    expect(body(fetchSpy.mock.calls[0]!)).toEqual({
      testimonial: {
        quote: BASE[0]!.quote,
        authorName: "Hana S.",
        authorRole: "Engineering Lead",
        company: "Halcyon",
        initials: "",
        avatarKey: null,
        visible: true,
      },
      version: 3,
    });
    expect(await screen.findByText("Testimonial saved")).toBeInTheDocument();
    expect(rows()[0]).toHaveTextContent("Hana S.");
    expect(refresh).toHaveBeenCalled();
  });

  it("[TST-036] a new testimonial is created first in the list and its order version is used by the next reorder", async () => {
    const user = userEvent.setup();
    const created = item(0, {
      id: "00000000-0000-4000-8000-0000000000aa",
      authorName: "Rafi Karim",
      quote: "Great to work with.",
      authorRole: "",
      company: "",
      version: 1,
    });
    fetchSpy
      .mockResolvedValueOnce(json(201, { testimonial: created, orderVersion: 8 }))
      .mockResolvedValueOnce(json(200, { orderVersion: 9 }));
    setup();
    await user.click(screen.getByRole("button", { name: "Add testimonial" }));
    const sheet = await screen.findByRole("dialog", { name: "Add testimonial" });
    await user.type(within(sheet).getByLabelText("Quote"), "Great to work with.");
    await user.type(within(sheet).getByLabelText("Name"), "Rafi Karim");
    await user.click(within(sheet).getByRole("button", { name: "Add testimonial" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(fetchSpy.mock.calls[0]![0]).toBe("/api/admin/testimonials");
    expect(body(fetchSpy.mock.calls[0]!)).toMatchObject({
      quote: "Great to work with.",
      authorName: "Rafi Karim",
      visible: true,
    });
    expect(rows()[0]).toHaveTextContent("Rafi Karim");
    expect(rows()).toHaveLength(4);
    fireEvent.keyDown(handle("Hana Sato"), { key: " " });
    fireEvent.keyDown(handle("Hana Sato"), { key: "ArrowUp" });
    fireEvent.keyDown(handle("Hana Sato"), { key: " " });
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(2));
    expect(body(fetchSpy.mock.calls[1]!).version).toBe(8);
  });

  it("[TST-036] an empty name focuses the Name field with aria-invalid and the error, nothing is sent", async () => {
    const user = userEvent.setup();
    setup(list(), "?edit=new");
    const sheet = await screen.findByRole("dialog", { name: "Add testimonial" });
    await user.type(within(sheet).getByLabelText("Quote"), "Lovely.");
    await user.click(within(sheet).getByRole("button", { name: "Add testimonial" }));
    const name = within(sheet).getByLabelText("Name");
    await waitFor(() => expect(name).toHaveFocus());
    expect(name).toHaveAttribute("aria-invalid", "true");
    expect(name).toHaveAccessibleDescription("Enter the name");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("[TST-036] a 409 on save shows the inline conflict alert whose Reload takes focus and loads the latest", async () => {
    const user = userEvent.setup();
    fetchSpy
      .mockResolvedValueOnce(json(409, { error: { code: "version_conflict", message: "stale" } }))
      .mockResolvedValueOnce(json(200, item(0, { authorName: "Changed elsewhere", version: 4 })))
      .mockResolvedValueOnce(json(200, item(0, { authorName: "Changed elsewhere", version: 4 })));
    setup(list(), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog", { name: "Edit testimonial" });
    await user.click(within(sheet).getByRole("button", { name: "Save changes" }));
    const alert = await within(sheet).findByRole("alert");
    expect(alert).toHaveTextContent(
      "This testimonial changed in another tab. Reload to see the latest.",
    );
    const reload = within(alert).getByRole("button", { name: "Reload" });
    await waitFor(() => expect(reload).toHaveFocus());
    await user.click(reload);
    await waitFor(() =>
      expect(within(sheet).getByLabelText("Name")).toHaveValue("Changed elsewhere"),
    );
    expect(within(sheet).queryByRole("alert")).toBeNull();
  });

  it("[TST-036] a failed save (not a 409) shows an inline alert with Retry, never only a toast", async () => {
    const user = userEvent.setup();
    fetchSpy
      .mockResolvedValueOnce(json(500, { error: { code: "internal", message: "boom" } }))
      .mockResolvedValueOnce(json(200, { testimonial: item(0, { version: 4 }) }));
    setup(list(), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog", { name: "Edit testimonial" });
    await user.click(within(sheet).getByRole("button", { name: "Save changes" }));
    const alert = await within(sheet).findByRole("alert");
    expect(alert).toHaveTextContent("Couldn't save changes. Check your connection and try again.");
    await user.click(within(alert).getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("[TST-036] a rate-limited save shows the wait in the inline alert, without Retry", async () => {
    const user = userEvent.setup();
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { code: "rate_limited", message: "slow down" } }), {
        status: 429,
        headers: { "content-type": "application/json", "retry-after": "90" },
      }),
    );
    setup(list(), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog", { name: "Edit testimonial" });
    await user.click(within(sheet).getByRole("button", { name: "Save changes" }));
    const alert = await within(sheet).findByRole("alert");
    expect(alert).toHaveTextContent("Too many attempts. Try again in 2 minutes.");
    expect(within(alert).queryByRole("button", { name: "Retry" })).toBeNull();
    expect(screen.getByRole("dialog", { name: "Edit testimonial" })).toBeInTheDocument();
  });

  const gone = () => json(404, { error: { code: "not_found", message: "gone" } });
  const goneToasts = () => screen.queryAllByText("This testimonial no longer exists");

  it("[TST-036] a save of a testimonial removed elsewhere (404) toasts once, reloads the list and closes", async () => {
    const user = userEvent.setup();
    fetchSpy
      .mockResolvedValueOnce(gone())
      .mockResolvedValueOnce(json(200, list([item(1), item(2)], { orderVersion: 6 })));
    setup(list(), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog", { name: "Edit testimonial" });
    await user.click(within(sheet).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(rows()).toHaveLength(2));
    expect(fetchSpy.mock.calls[1]![0]).toBe("/api/admin/testimonials");
    await new Promise((r) => setTimeout(r, 30));
    expect(goneToasts()).toHaveLength(1);
  });

  it("[TST-036] after a 404 on save the sheet closes before the list read answers, with one toast", async () => {
    const user = userEvent.setup();
    let answer: (res: Response) => void = () => {};
    const listRead = new Promise<Response>((resolve) => {
      answer = resolve;
    });
    fetchSpy.mockResolvedValueOnce(gone()).mockReturnValueOnce(listRead);
    setup(list(), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog", { name: "Edit testimonial" });
    await user.click(within(sheet).getByRole("button", { name: "Save changes" }));
    // The list read is still pending: the sheet is already closed and the toast shown once.
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(2));
    expect(fetchSpy.mock.calls[1]![0]).toBe("/api/admin/testimonials");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(goneToasts()).toHaveLength(1);
    expect(rows()).toHaveLength(3);
    await act(async () => answer(json(200, list([item(1), item(2)], { orderVersion: 6 }))));
    await waitFor(() => expect(rows()).toHaveLength(2));
    await new Promise((r) => setTimeout(r, 30));
    expect(goneToasts()).toHaveLength(1);
  });

  it("[TST-037] a delete of a testimonial removed elsewhere (404) toasts once, reloads the list and closes", async () => {
    const user = userEvent.setup();
    fetchSpy
      .mockResolvedValueOnce(gone())
      .mockResolvedValueOnce(json(200, list([item(0), item(2)], { orderVersion: 6 })));
    setup(list(), `?edit=${ids[1]}`);
    const sheet = await screen.findByRole("dialog", { name: "Edit testimonial" });
    await user.click(within(sheet).getByRole("button", { name: "Delete" }));
    const confirm = await screen.findByRole("dialog", { name: "Delete this testimonial?" });
    await user.click(within(confirm).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(rows()).toHaveLength(2));
    await new Promise((r) => setTimeout(r, 30));
    expect(goneToasts()).toHaveLength(1);
  });

  it("[TST-036] Reload after a 409 on a testimonial removed elsewhere (404) toasts once, reloads the list and closes", async () => {
    const user = userEvent.setup();
    fetchSpy
      .mockResolvedValueOnce(json(409, { error: { code: "version_conflict", message: "stale" } }))
      .mockResolvedValueOnce(gone())
      .mockResolvedValueOnce(gone())
      .mockResolvedValueOnce(json(200, list([item(1), item(2)], { orderVersion: 6 })));
    setup(list(), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog", { name: "Edit testimonial" });
    await user.click(within(sheet).getByRole("button", { name: "Save changes" }));
    const alert = await within(sheet).findByRole("alert");
    await user.click(within(alert).getByRole("button", { name: "Reload" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(rows()).toHaveLength(2));
    expect(fetchSpy.mock.calls[3]![0]).toBe("/api/admin/testimonials");
    await new Promise((r) => setTimeout(r, 30));
    expect(goneToasts()).toHaveLength(1);
  });

  it("[TST-036] while offline Save and Delete are disabled and the banner shows in the sheet", async () => {
    setup(list(), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog", { name: "Edit testimonial" });
    act(() => {
      vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
      window.dispatchEvent(new Event("offline"));
    });
    await waitFor(() =>
      expect(within(sheet).getByRole("button", { name: "Save changes" })).toBeDisabled(),
    );
    expect(within(sheet).getByRole("button", { name: "Delete" })).toBeDisabled();
    expect(sheet.querySelector('[data-slot="offline-banner"]')).toBeInTheDocument();
    act(() => {
      vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
      window.dispatchEvent(new Event("online"));
    });
  });

  it("[TST-037] Delete asks first, then deletes with the version, toasts and drops the row", async () => {
    const user = userEvent.setup();
    fetchSpy.mockResolvedValue(json(200, { ok: true, orderVersion: 5 }));
    setup(list(), `?edit=${ids[1]}`);
    const sheet = await screen.findByRole("dialog", { name: "Edit testimonial" });
    await user.click(within(sheet).getByRole("button", { name: "Delete" }));
    const confirm = await screen.findByRole("dialog", { name: "Delete this testimonial?" });
    expect(confirm).toHaveTextContent(
      "The quote from Priya Desai is removed from the site and the admin. This can't be undone.",
    );
    await user.click(within(confirm).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe(`/api/admin/testimonials/${ids[1]}`);
    expect((init as RequestInit).method).toBe("DELETE");
    expect(body(fetchSpy.mock.calls[0]!)).toEqual({ version: 1 });
    expect(await screen.findByText("Testimonial deleted")).toBeInTheDocument();
    expect(rows()).toHaveLength(2);
  });

  it("[TST-037] Cancel in the delete dialog returns focus to the clicked Delete", async () => {
    const user = userEvent.setup();
    setup(list(), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog", { name: "Edit testimonial" });
    const del = within(sheet).getByRole("button", { name: "Delete" });
    await user.click(del);
    const confirm = await screen.findByRole("dialog", { name: "Delete this testimonial?" });
    await user.click(within(confirm).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(del).toHaveFocus());
  });

  it("[TST-037] a 409 on delete shows the inline conflict alert and reloads the list", async () => {
    const user = userEvent.setup();
    fetchSpy
      .mockResolvedValueOnce(json(409, { error: { code: "version_conflict", message: "stale" } }))
      .mockResolvedValueOnce(json(200, list([item(0, { authorName: "Renamed", version: 9 })])));
    setup(list(), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog", { name: "Edit testimonial" });
    await user.click(within(sheet).getByRole("button", { name: "Delete" }));
    const confirm = await screen.findByRole("dialog", { name: "Delete this testimonial?" });
    await user.click(within(confirm).getByRole("button", { name: "Delete" }));
    const alert = await within(sheet).findByRole("alert");
    expect(alert).toHaveTextContent("This testimonial changed in another tab.");
    await waitFor(() =>
      expect(within(alert).getByRole("button", { name: "Reload" })).toHaveFocus(),
    );
    await waitFor(() => expect(rows()[0]).toHaveTextContent("Renamed"));
  });

  it("[TST-038] a dirty sheet asks the leave dialog with the field count; Keep editing keeps the edits", async () => {
    const user = userEvent.setup();
    setup(list(), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog", { name: "Edit testimonial" });
    await user.type(within(sheet).getByLabelText("Company"), " Inc");
    await user.click(within(sheet).getByRole("switch", { name: "Show on site" }));
    await user.click(within(sheet).getByRole("button", { name: "Cancel" }));
    const leave = await screen.findByRole("dialog", { name: "Leave without saving?" });
    expect(leave).toHaveTextContent(
      "You changed 2 fields on this testimonial. If you leave now, those changes are lost.",
    );
    await user.click(within(leave).getByRole("button", { name: "Keep editing" }));
    expect(within(sheet).getByLabelText("Company")).toHaveValue("Halcyon Inc");
  });

  it("[TST-035] the photo row shows the stored photo; Remove clears it so Save sends avatarKey null", async () => {
    const user = userEvent.setup();
    fetchSpy.mockResolvedValue(
      json(200, { testimonial: item(2, { avatarKey: null, avatar: null }) }),
    );
    setup(list(), `?edit=${ids[2]}`);
    const sheet = await screen.findByRole("dialog", { name: "Edit testimonial" });
    const photo = within(sheet).getByTestId("testimonial-photo-row");
    expect(photo.querySelector('[data-slot="logo-tile"]')).toHaveClass("rounded-full");
    expect(within(photo).getByRole("button", { name: "Replace" })).toBeInTheDocument();
    await user.click(within(photo).getByRole("button", { name: "Remove" }));
    expect(photo).toHaveTextContent("No photo yet");
    await user.click(within(sheet).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(fetchSpy).toHaveBeenCalled());
    expect(body(fetchSpy.mock.calls[0]!).testimonial.avatarKey).toBeNull();
  });

  it("[TST-010] a picked photo is uploaded with kind avatar to the testimonials process route", async () => {
    const fetcher = vi.fn(async (url: string) =>
      url === "/api/admin/storage/presign"
        ? {
            ok: true as const,
            data: { key: "uploads/2026/p.png", url: "https://put", headers: {} },
          }
        : {
            ok: true as const,
            data: {
              key: "uploads/2026/p-w256.webp",
              variants: [],
              width: 200,
              height: 200,
            },
          },
    );
    const put = vi.fn(async () => 200);
    setup(list(), `?edit=${ids[0]}`, { fetcher: fetcher as never, put });
    const sheet = await screen.findByRole("dialog", { name: "Edit testimonial" });
    const input = sheet.querySelector<HTMLInputElement>('input[type="file"]')!;
    fireEvent.change(input, {
      target: { files: [new File([new Uint8Array(10)], "hana.png", { type: "image/png" })] },
    });
    const photo = within(sheet).getByTestId("testimonial-photo-row");
    await waitFor(() => expect(photo).toHaveTextContent("hana.png"));
    expect(fetcher).toHaveBeenCalledWith("/api/admin/testimonials/media/process", {
      method: "POST",
      json: { key: "uploads/2026/p.png", kind: "avatar" },
    });
    expect(photo.querySelector("img")!.getAttribute("src")).toContain("p-w256.webp");
  });

  it("[TST-010] an SVG is refused in the browser with the photo type message and nothing is uploaded", async () => {
    const fetcher = vi.fn();
    setup(list(), `?edit=${ids[0]}`, { fetcher: fetcher as never });
    const sheet = await screen.findByRole("dialog", { name: "Edit testimonial" });
    const input = sheet.querySelector<HTMLInputElement>('input[type="file"]')!;
    fireEvent.change(input, {
      target: { files: [new File(["<svg/>"], "me.svg", { type: "image/svg+xml" })] },
    });
    const photo = within(sheet).getByTestId("testimonial-photo-row");
    await waitFor(() => expect(photo).toHaveTextContent("Use a JPG, PNG or WebP photo"));
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("[TST-012] storage not configured disables Upload and links the storage settings; the rest still saves", async () => {
    setup(list(undefined, { storageConfigured: false }), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog", { name: "Edit testimonial" });
    const photo = within(sheet).getByTestId("testimonial-photo-row");
    expect(within(photo).getByRole("button", { name: "Upload" })).toBeDisabled();
    expect(within(sheet).getByRole("link", { name: "Configure Storage" })).toHaveAttribute(
      "href",
      "/admin/settings#storage",
    );
    expect(within(sheet).getByRole("button", { name: "Save changes" })).toBeEnabled();
  });

  it("[TST-038] the in-sheet Configure Storage link asks the leave dialog when the sheet is dirty", async () => {
    const user = userEvent.setup();
    setup(list(undefined, { storageConfigured: false }), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog", { name: "Edit testimonial" });
    await user.type(within(sheet).getByLabelText("Company"), " Inc");
    await user.click(within(sheet).getByRole("link", { name: "Configure Storage" }));
    const leave = await screen.findByRole("dialog", { name: "Leave without saving?" });
    expect(leave).toHaveTextContent("You changed 1 field on this testimonial.");
    await user.click(within(leave).getByRole("button", { name: "Discard changes" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/admin/settings#storage"));
  });

  it("[TST-085] the list and the open sheet have no axe violations", async () => {
    const { container } = setup();
    expect(await axe(container)).toHaveNoViolations();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Edit testimonial from Hana Sato" }));
    const sheet = await screen.findByRole("dialog", { name: "Edit testimonial" });
    expect(await axe(sheet)).toHaveNoViolations();
  });
});
