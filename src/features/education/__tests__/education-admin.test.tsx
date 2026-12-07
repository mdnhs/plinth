import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { LeaveDialog, useUnsavedChanges } from "@/features/admin-shell/client";
import { Toaster, toast } from "@/shared/ui/toast";
import { TooltipProvider } from "@/shared/ui/tooltip";
import { EducationAdmin } from "../components/admin/education-admin";
import type { AdminEducation, AdminEducationList } from "../schemas/education";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh, push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/admin/education",
}));
// The mobile layout has its own suite (education-mobile.test.tsx); jsdom applies no CSS, so both would show here.
vi.mock("../components/admin/mobile-education-list", () => ({ MobileEducationList: () => null }));

const ids = [
  "00000000-0000-4000-8000-000000000001",
  "00000000-0000-4000-8000-000000000002",
  "00000000-0000-4000-8000-000000000003",
];

function entry(i: number, over: Partial<AdminEducation> = {}): AdminEducation {
  const base: AdminEducation[] = [
    {
      id: ids[0]!,
      type: "degree",
      degree: "BSc in Computer Science and Engineering",
      institution: "Westbrook Institute of Technology",
      location: "Lisbon, Portugal",
      startYear: 2019,
      endYear: 2023,
      result: "CGPA 3.50 / 4.00",
      logoKey: null,
      logo: null,
      visible: true,
      position: 0,
      version: 3,
      updatedAt: "2026-12-01T12:00:00.000Z",
    },
    {
      id: ids[1]!,
      type: "course",
      degree: "Advanced React",
      institution: "Frontend Masters",
      location: "",
      startYear: 2024,
      endYear: null,
      result: "",
      logoKey: null,
      logo: null,
      visible: false,
      position: 1,
      version: 1,
      updatedAt: "2026-12-01T12:00:00.000Z",
    },
    {
      id: ids[2]!,
      type: "certificate",
      degree: "AWS Cloud Practitioner",
      institution: "Amazon Web Services",
      location: "Online",
      startYear: 2022,
      endYear: 2022,
      result: "",
      logoKey: null,
      logo: null,
      visible: true,
      position: 2,
      version: 2,
      updatedAt: "2026-12-01T12:00:00.000Z",
    },
  ];
  return { ...base[i]!, ...over };
}

function list(items = [entry(0), entry(1), entry(2)], over: Partial<AdminEducationList> = {}) {
  return {
    items,
    orderVersion: 4,
    storageConfigured: true,
    storagePublicBaseUrl: "https://media.example",
    ...over,
  } satisfies AdminEducationList;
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
  return { ...view, onUrlUpdate };
}

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

// By slot, not role: an open modal sheet hides the list from the accessibility tree, and toasts are list items too.
const rows = () => [...document.querySelectorAll<HTMLElement>('[data-slot="education-row"]')];
const handle = (name: string) => screen.getByRole("button", { name: `Reorder ${name}` });
const liveRegion = () => document.querySelector('[data-slot="education-live-region"]')!;

describe("EducationAdmin (/admin/education)", () => {
  let fetchSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    refresh.mockClear();
    act(() => toast.dismissAll());
    act(() => useUnsavedChanges.getState().reset());
    fetchSpy = vi.spyOn(globalThis, "fetch");
  });
  afterEach(() => fetchSpy.mockRestore());

  it("[EDU-030] renders the header, one row per entry and the tip", () => {
    setup();
    expect(screen.getByRole("heading", { level: 1, name: "Education" })).toBeInTheDocument();
    expect(
      screen.getByText("Degrees and courses. Short entries edit in a side panel — no page change."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add education" })).toBeInTheDocument();
    expect(rows()).toHaveLength(3);
    const first = rows()[0]!;
    expect(first).toHaveTextContent("BSc in Computer Science and Engineering");
    expect(first).toHaveTextContent("Westbrook Institute of Technology · Lisbon, Portugal");
    expect(first).toHaveTextContent("2019 – 2023");
    expect(first).toHaveTextContent("Published");
    expect(
      within(first).getByRole("button", { name: "Edit BSc in Computer Science and Engineering" }),
    ).toBeInTheDocument();
    expect(rows()[1]).toHaveTextContent("Draft");
    expect(rows()[1]).toHaveTextContent("Frontend Masters");
    expect(rows()[1]).toHaveTextContent("2024 – Present");
    expect(rows()[2]).toHaveTextContent("2022");
    expect(
      screen.getByText(
        "Add certifications or courses here too — mark them “Course” so they show in a smaller style.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("[EDU-032] with no entries the card is the empty state with Add education", () => {
    setup(list([]));
    expect(screen.getByText("No education yet")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Add a degree, course or certificate. It appears in the Education section of your homepage.",
      ),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Add education" })).toHaveLength(2);
  });

  it("[EDU-031] keyboard reorder announces the position and saves the order with the order version", async () => {
    fetchSpy.mockResolvedValue(json(200, { orderVersion: 5 }));
    setup();
    fireEvent.keyDown(handle("Advanced React"), { key: " " });
    fireEvent.keyDown(handle("Advanced React"), { key: "ArrowUp" });
    expect(liveRegion()).toHaveTextContent("Advanced React, position 1 of 3");
    fireEvent.keyDown(handle("Advanced React"), { key: " " });
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe("/api/admin/education/order");
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({
      ids: [ids[1], ids[0], ids[2]],
      version: 4,
    });
    expect(rows()[0]).toHaveTextContent("Advanced React");
  });

  it("[EDU-031] at the list ends the impossible move is refused and said in the live region", () => {
    setup();
    const first = handle("BSc in Computer Science and Engineering");
    fireEvent.keyDown(first, { key: " " });
    fireEvent.keyDown(first, { key: "ArrowUp" });
    expect(liveRegion()).toHaveTextContent(
      "BSc in Computer Science and Engineering is already first, position 1 of 3.",
    );
    fireEvent.keyDown(first, { key: "Escape" });
    const last = handle("AWS Cloud Practitioner");
    fireEvent.keyDown(last, { key: " " });
    fireEvent.keyDown(last, { key: "ArrowDown" });
    expect(liveRegion()).toHaveTextContent(
      "AWS Cloud Practitioner is already last, position 3 of 3.",
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("[EDU-031] a refused move pressed twice is announced twice (the live region text changes)", () => {
    setup();
    const first = handle("BSc in Computer Science and Engineering");
    fireEvent.keyDown(first, { key: " " });
    fireEvent.keyDown(first, { key: "ArrowUp" });
    const once = liveRegion().textContent;
    fireEvent.keyDown(first, { key: "ArrowUp" });
    const twice = liveRegion().textContent;
    expect(once).toContain("is already first");
    expect(twice).toContain("is already first");
    expect(twice).not.toBe(once);
  });

  it("[EDU-031] the end handles say which move is possible (per OD-171)", () => {
    setup();
    expect(handle("BSc in Computer Science and Engineering")).toHaveAccessibleDescription(
      "Can move down only",
    );
    expect(handle("AWS Cloud Practitioner")).toHaveAccessibleDescription("Can move up only");
    expect(handle("Advanced React")).toHaveAccessibleDescription("");
  });

  it("[EDU-031] a 409 on the order reverts to the saved order before reloading, so a failed reload shows no unsaved order", async () => {
    fetchSpy
      .mockResolvedValueOnce(json(409, { error: { code: "version_conflict", message: "stale" } }))
      .mockResolvedValueOnce(json(500, { error: { code: "internal", message: "boom" } }));
    setup();
    fireEvent.keyDown(handle("Advanced React"), { key: " " });
    fireEvent.keyDown(handle("Advanced React"), { key: "ArrowUp" });
    fireEvent.keyDown(handle("Advanced React"), { key: " " });
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(rows()[1]).toHaveTextContent("Advanced React"));
    expect(rows()[0]).toHaveTextContent("BSc in Computer Science and Engineering");
  });

  it("[EDU-031] with one entry the handle is aria-disabled and does nothing", () => {
    setup(list([entry(0)]));
    const only = handle("BSc in Computer Science and Engineering");
    expect(only).toHaveAttribute("aria-disabled", "true");
    fireEvent.keyDown(only, { key: " " });
    expect(only).toHaveAttribute("aria-pressed", "false");
    expect(liveRegion()).toHaveTextContent("");
  });

  it("[EDU-031] a failed order save reverts the list and drops the save queued behind it", async () => {
    let first!: (r: Response) => void;
    fetchSpy
      .mockImplementationOnce(() => new Promise<Response>((r) => (first = r)))
      .mockResolvedValue(json(200, { orderVersion: 6 }));
    setup();
    const h = () => handle("AWS Cloud Practitioner");
    fireEvent.keyDown(h(), { key: " " });
    fireEvent.keyDown(h(), { key: "ArrowUp" });
    fireEvent.keyDown(h(), { key: " " });
    fireEvent.keyDown(h(), { key: " " });
    fireEvent.keyDown(h(), { key: "ArrowUp" });
    fireEvent.keyDown(h(), { key: " " });
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
    await act(async () => first(json(500, { error: { code: "internal", message: "boom" } })));
    expect(await screen.findByText("Couldn't save changes")).toBeInTheDocument();
    expect(rows()[2]).toHaveTextContent("AWS Cloud Practitioner");
    await new Promise((r) => setTimeout(r, 20));
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("[EDU-031] a 409 on the order reloads the list with the conflict toast", async () => {
    fetchSpy
      .mockResolvedValueOnce(json(409, { error: { code: "version_conflict", message: "stale" } }))
      .mockResolvedValueOnce(json(200, list([entry(2), entry(0), entry(1)], { orderVersion: 9 })));
    setup();
    fireEvent.keyDown(handle("Advanced React"), { key: " " });
    fireEvent.keyDown(handle("Advanced React"), { key: "ArrowUp" });
    fireEvent.keyDown(handle("Advanced React"), { key: " " });
    expect(
      await screen.findByText("The list order changed in another tab. Reload to see the latest."),
    ).toBeInTheDocument();
    await waitFor(() => expect(rows()[0]).toHaveTextContent("AWS Cloud Practitioner"));
  });

  it("[EDU-031] a refresh landing while an order save runs keeps the newer local order; a stale one is ignored", async () => {
    let finish!: (r: Response) => void;
    fetchSpy
      .mockImplementationOnce(() => new Promise<Response>((r) => (finish = r)))
      .mockResolvedValueOnce(json(200, { orderVersion: 6 }));
    const { rerender } = setup();
    fireEvent.keyDown(handle("Advanced React"), { key: " " });
    fireEvent.keyDown(handle("Advanced React"), { key: "ArrowUp" });
    fireEvent.keyDown(handle("Advanced React"), { key: " " });
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
    // router.refresh() after an earlier save lands now: the server read still has the old order (version 4).
    rerender(<EducationAdmin initial={list()} />);
    expect(rows()[0]).toHaveTextContent("Advanced React");
    await act(async () => finish(json(200, { orderVersion: 5 })));
    // Another stale read (version 4 < 5) is ignored too.
    rerender(<EducationAdmin initial={list()} />);
    expect(rows()[0]).toHaveTextContent("Advanced React");
    fireEvent.keyDown(handle("AWS Cloud Practitioner"), { key: " " });
    fireEvent.keyDown(handle("AWS Cloud Practitioner"), { key: "ArrowUp" });
    fireEvent.keyDown(handle("AWS Cloud Practitioner"), { key: " " });
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(2));
    expect(JSON.parse(String((fetchSpy.mock.calls[1]![1] as RequestInit).body))).toEqual({
      ids: [ids[1], ids[2], ids[0]],
      version: 5,
    });
    // A newer read (another tab, version 7) is taken.
    rerender(
      <EducationAdmin initial={list([entry(2), entry(0), entry(1)], { orderVersion: 7 })} />,
    );
    await waitFor(() => expect(rows()[0]).toHaveTextContent("AWS Cloud Practitioner"));
    expect(rows()[1]).toHaveTextContent("BSc in Computer Science");
  });

  it("[EDU-033] Edit opens the sheet as ?edit=<id> and Add education as ?edit=new", async () => {
    const user = userEvent.setup();
    const { onUrlUpdate } = setup();
    await user.click(
      screen.getByRole("button", { name: "Edit BSc in Computer Science and Engineering" }),
    );
    const sheet = await screen.findByRole("dialog", { name: "Edit education" });
    expect(sheet).toHaveAccessibleDescription("Changes publish when you click Save.");
    await waitFor(() =>
      expect(onUrlUpdate.mock.calls.at(-1)![0].queryString).toBe(`?edit=${ids[0]}`),
    );
    expect(onUrlUpdate.mock.calls.at(-1)![0].options.history).toBe("push");
    expect(within(sheet).getByLabelText("Degree")).toHaveValue(
      "BSc in Computer Science and Engineering",
    );
    await user.click(within(sheet).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await user.click(screen.getByRole("button", { name: "Add education" }));
    const added = await screen.findByRole("dialog", { name: "Add education" });
    expect(within(added).queryByRole("button", { name: "Delete" })).toBeNull();
    expect(within(added).getByRole("button", { name: "Add education" })).toBeInTheDocument();
    await waitFor(() => expect(onUrlUpdate.mock.calls.at(-1)![0].queryString).toBe("?edit=new"));
  });

  it("[EDU-033] a URL with ?edit=<id> opens that entry's sheet", async () => {
    setup(list(), `?edit=${ids[1]}`);
    const sheet = await screen.findByRole("dialog", { name: "Edit education" });
    expect(within(sheet).getByLabelText("Course")).toHaveValue("Advanced React");
  });

  it("[EDU-033] an unknown id toasts 'This entry no longer exists' and closes", async () => {
    const { onUrlUpdate } = setup(list(), "?edit=00000000-0000-4000-8000-00000000ffff");
    expect(await screen.findByText("This entry no longer exists")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(onUrlUpdate.mock.calls.at(-1)![0].queryString).toBe(""));
  });

  it("[EDU-033] closing returns focus to the Edit button that opened the sheet", async () => {
    const user = userEvent.setup();
    setup();
    const edit = screen.getByRole("button", { name: "Edit Advanced React" });
    await user.click(edit);
    await user.click(await screen.findByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(edit).toHaveFocus());
  });

  it("[EDU-034] the Degree label follows the type and the years are selects", async () => {
    const user = userEvent.setup();
    setup(list(), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog");
    const type = within(sheet).getByRole("radiogroup", { name: "Type" });
    expect(
      within(type)
        .getAllByRole("radio")
        .map((r) => r.textContent),
    ).toEqual(["Degree", "Course", "Certificate"]);
    await user.click(within(type).getByRole("radio", { name: "Certificate" }));
    expect(within(sheet).getByLabelText("Certificate")).toHaveValue(
      "BSc in Computer Science and Engineering",
    );
    expect(within(sheet).getByLabelText("Start year")).toHaveValue("2019");
    expect(within(sheet).getByLabelText("End year")).toHaveValue("2023");
    expect(within(sheet).getByRole("switch", { name: "Show on site" })).toBeChecked();
    expect(within(sheet).getByRole("switch", { name: "Show on site" })).toHaveAccessibleDescription(
      "Hidden entries stay here as drafts.",
    );
    expect(within(sheet).getByLabelText("Result (optional)")).toHaveAccessibleDescription(
      "Leave empty to hide it on the site.",
    );
  });

  it("[EDU-036] Save sends { education, version }, updates the row, toasts and closes", async () => {
    const user = userEvent.setup();
    const saved = entry(0, { degree: "MSc in Computer Science", version: 4 });
    fetchSpy.mockResolvedValue(json(200, { entry: saved }));
    setup(list(), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog");
    const degree = within(sheet).getByLabelText("Degree");
    await user.clear(degree);
    await user.type(degree, "MSc in Computer Science");
    await user.click(within(sheet).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe(`/api/admin/education/${ids[0]}`);
    expect((init as RequestInit).method).toBe("PUT");
    expect(JSON.parse(String((init as RequestInit).body))).toMatchObject({
      version: 3,
      education: { degree: "MSc in Computer Science", startYear: 2019, endYear: 2023 },
    });
    expect(screen.getByText("Education saved")).toBeInTheDocument();
    expect(rows()[0]).toHaveTextContent("MSc in Computer Science");
    expect(refresh).toHaveBeenCalled();
  });

  it("[EDU-036] a new entry is created at the top and its order version is used by the next reorder", async () => {
    const user = userEvent.setup();
    const created = entry(0, {
      id: "00000000-0000-4000-8000-000000000009",
      degree: "MSc in Data Science",
      version: 1,
    });
    fetchSpy
      .mockResolvedValueOnce(json(201, { entry: created, orderVersion: 5 }))
      .mockResolvedValueOnce(json(200, { orderVersion: 6 }));
    setup();
    await user.click(screen.getByRole("button", { name: "Add education" }));
    const sheet = await screen.findByRole("dialog", { name: "Add education" });
    await user.type(within(sheet).getByLabelText("Degree"), "MSc in Data Science");
    await user.type(within(sheet).getByLabelText("Institution"), "Westbrook");
    await user.selectOptions(within(sheet).getByLabelText("Start year"), "2024");
    await user.click(within(sheet).getByRole("button", { name: "Add education" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(JSON.parse(String((fetchSpy.mock.calls[0]![1] as RequestInit).body))).toMatchObject({
      type: "degree",
      degree: "MSc in Data Science",
      startYear: 2024,
      endYear: null,
      visible: true,
    });
    expect(rows()[0]).toHaveTextContent("MSc in Data Science");
    expect(rows()[0]).toHaveTextContent("Published");
    fireEvent.keyDown(handle("Advanced React"), { key: " " });
    fireEvent.keyDown(handle("Advanced React"), { key: "ArrowUp" });
    fireEvent.keyDown(handle("Advanced React"), { key: " " });
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(2));
    expect(JSON.parse(String((fetchSpy.mock.calls[1]![1] as RequestInit).body)).version).toBe(5);
  });

  it("[EDU-036] a missing start year focuses the Start year select with aria-invalid and the error", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole("button", { name: "Add education" }));
    const sheet = await screen.findByRole("dialog", { name: "Add education" });
    await user.type(within(sheet).getByLabelText("Degree"), "বিএসসি কম্পিউটার বিজ্ঞান");
    await user.type(within(sheet).getByLabelText("Institution"), "ঢাকা বিশ্ববিদ্যালয়");
    await user.click(within(sheet).getByRole("button", { name: "Add education" }));
    const start = within(sheet).getByLabelText("Start year");
    await waitFor(() => expect(start).toHaveFocus());
    expect(start).toHaveAttribute("aria-invalid", "true");
    expect(start).toHaveAccessibleDescription("Choose a year");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("[EDU-036] an end year before the start year marks End year invalid with its message", async () => {
    const user = userEvent.setup();
    setup(list(), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog");
    await user.selectOptions(within(sheet).getByLabelText("Start year"), "2024");
    await user.click(within(sheet).getByRole("button", { name: "Save changes" }));
    const end = within(sheet).getByLabelText("End year");
    await waitFor(() => expect(end).toHaveFocus());
    expect(end).toHaveAttribute("aria-invalid", "true");
    expect(end).toHaveAccessibleDescription("The end year can't be before the start year");
  });

  it("[EDU-036] a 409 on save shows an inline conflict alert whose Reload takes focus and works from the keyboard", async () => {
    const user = userEvent.setup();
    const fresh = entry(0, { degree: "Changed elsewhere", version: 4 });
    fetchSpy
      .mockResolvedValueOnce(json(409, { error: { code: "version_conflict", message: "stale" } }))
      // A new Response per call: a body can be read once.
      .mockImplementation(async () => json(200, fresh));
    setup(list(), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog");
    await user.click(within(sheet).getByRole("button", { name: "Save changes" }));
    const alert = await within(sheet).findByRole("alert");
    expect(alert).toHaveTextContent("This entry changed in another tab. Reload to see the latest.");
    const reload = within(alert).getByRole("button", { name: "Reload" });
    await waitFor(() => expect(reload).toHaveFocus());
    await user.keyboard("{Enter}");
    await waitFor(() =>
      expect(within(sheet).getByLabelText("Degree")).toHaveValue("Changed elsewhere"),
    );
    expect(within(sheet).queryByRole("alert")).toBeNull();
    expect(rows()[0]).toHaveTextContent("Changed elsewhere");
  });

  it("[EDU-036] a 409 on save refreshes the list entry, so the reopened sheet sends the current version", async () => {
    const user = userEvent.setup();
    const fresh = entry(0, { degree: "Changed elsewhere", version: 4 });
    fetchSpy
      .mockResolvedValueOnce(json(409, { error: { code: "version_conflict", message: "stale" } }))
      .mockResolvedValueOnce(json(200, fresh))
      .mockResolvedValueOnce(json(200, { entry: { ...fresh, version: 5 } }));
    setup(list(), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog");
    await user.click(within(sheet).getByRole("button", { name: "Save changes" }));
    await within(sheet).findByRole("alert");
    await waitFor(() => expect(rows()[0]).toHaveTextContent("Changed elsewhere"));
    await user.click(within(sheet).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await user.click(screen.getByRole("button", { name: "Edit Changed elsewhere" }));
    const reopened = await screen.findByRole("dialog");
    expect(within(reopened).getByLabelText("Degree")).toHaveValue("Changed elsewhere");
    await user.click(within(reopened).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(3));
    expect(JSON.parse(String((fetchSpy.mock.calls[2]![1] as RequestInit).body)).version).toBe(4);
  });

  it("[EDU-036] after a successful Reload focus goes to the first field (not to the page body)", async () => {
    const user = userEvent.setup();
    fetchSpy
      .mockResolvedValueOnce(json(409, { error: { code: "version_conflict", message: "stale" } }))
      .mockImplementation(async () => json(200, entry(0, { version: 4 })));
    setup(list(), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog");
    await user.click(within(sheet).getByRole("button", { name: "Save changes" }));
    const reload = await within(sheet).findByRole("button", { name: "Reload" });
    await waitFor(() => expect(reload).toHaveFocus());
    await user.keyboard("{Enter}");
    await waitFor(() => expect(within(sheet).queryByRole("alert")).toBeNull());
    await waitFor(() => expect(within(sheet).getByRole("radio", { name: "Degree" })).toHaveFocus());
  });

  it("[EDU-036] a second 409 while the alert is shown announces it again and moves focus back to Reload", async () => {
    const user = userEvent.setup();
    const conflict = () => json(409, { error: { code: "version_conflict", message: "stale" } });
    fetchSpy.mockImplementation(async (_url: unknown, init?: RequestInit) =>
      init?.method === "PUT" ? conflict() : json(200, entry(0, { version: 4 })),
    );
    setup(list(), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog");
    await user.click(within(sheet).getByRole("button", { name: "Save changes" }));
    const first = await within(sheet).findByRole("alert");
    await waitFor(() =>
      expect(within(first).getByRole("button", { name: "Reload" })).toHaveFocus(),
    );
    await user.click(within(sheet).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(first).not.toBeInTheDocument());
    const second = within(sheet).getByRole("alert");
    expect(second).toHaveTextContent("This entry changed in another tab.");
    await waitFor(() =>
      expect(within(second).getByRole("button", { name: "Reload" })).toHaveFocus(),
    );
  });

  it("[EDU-036] a failed save (not a 409) shows an inline alert in the sheet whose Retry saves again", async () => {
    const user = userEvent.setup();
    fetchSpy
      .mockResolvedValueOnce(json(500, { error: { code: "internal", message: "boom" } }))
      .mockResolvedValueOnce(json(200, { entry: entry(0, { version: 4 }) }));
    setup(list(), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog");
    await user.click(within(sheet).getByRole("button", { name: "Save changes" }));
    const alert = await within(sheet).findByRole("alert");
    expect(alert).toHaveTextContent("Couldn't save changes. Check your connection and try again.");
    const retry = within(alert).getByRole("button", { name: "Retry" });
    await waitFor(() => expect(retry).toHaveFocus());
    await user.keyboard("{Enter}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(screen.getByText("Education saved")).toBeInTheDocument();
  });

  it("[EDU-036] pressing Retry keeps the focus in the form (the first field) while the save runs again", async () => {
    const user = userEvent.setup();
    let finish!: (r: Response) => void;
    fetchSpy
      .mockResolvedValueOnce(json(500, { error: { code: "internal", message: "boom" } }))
      .mockImplementationOnce(() => new Promise<Response>((r) => (finish = r)));
    setup(list(), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog");
    await user.click(within(sheet).getByRole("button", { name: "Save changes" }));
    const retry = await within(sheet).findByRole("button", { name: "Retry" });
    await waitFor(() => expect(retry).toHaveFocus());
    await user.keyboard("{Enter}");
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(within(sheet).getByRole("radio", { name: "Degree" })).toHaveFocus());
    await act(async () => finish(json(200, { entry: entry(0, { version: 4 }) })));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("[EDU-036] while offline Save is disabled", async () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    try {
      setup(list(), `?edit=${ids[0]}`);
      const sheet = await screen.findByRole("dialog");
      expect(within(sheet).getByRole("button", { name: "Save changes" })).toBeDisabled();
      expect(within(sheet).getByRole("button", { name: "Delete" })).toBeDisabled();
      expect(within(sheet).getByRole("status")).toHaveTextContent("You’re offline.");
    } finally {
      online.mockRestore();
    }
  });

  it("[EDU-037] Delete asks first, then deletes, toasts and uses the returned order version", async () => {
    const user = userEvent.setup();
    fetchSpy
      .mockResolvedValueOnce(json(200, { ok: true, orderVersion: 7 }))
      .mockResolvedValueOnce(json(200, { orderVersion: 8 }));
    setup(list(), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog");
    await user.click(within(sheet).getByRole("button", { name: "Delete" }));
    const confirm = await screen.findByRole("dialog", { name: "Delete this entry?" });
    expect(confirm).toHaveTextContent(
      "It is removed from the site and the admin. This can't be undone.",
    );
    await user.click(within(confirm).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(JSON.parse(String((fetchSpy.mock.calls[0]![1] as RequestInit).body))).toEqual({
      version: 3,
    });
    expect(screen.getByText("Entry deleted")).toBeInTheDocument();
    expect(screen.queryByText("This entry no longer exists")).toBeNull();
    expect(rows()).toHaveLength(2);
    fireEvent.keyDown(handle("AWS Cloud Practitioner"), { key: " " });
    fireEvent.keyDown(handle("AWS Cloud Practitioner"), { key: "ArrowUp" });
    fireEvent.keyDown(handle("AWS Cloud Practitioner"), { key: " " });
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(2));
    expect(JSON.parse(String((fetchSpy.mock.calls[1]![1] as RequestInit).body)).version).toBe(7);
  });

  it("[EDU-037] a 409 on delete shows the conflict toast and reloads the list", async () => {
    const user = userEvent.setup();
    fetchSpy
      .mockResolvedValueOnce(json(409, { error: { code: "version_conflict", message: "stale" } }))
      .mockResolvedValueOnce(json(200, list([entry(0, { version: 9 }), entry(1), entry(2)])));
    setup(list(), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog");
    await user.click(within(sheet).getByRole("button", { name: "Delete" }));
    await user.click(
      within(await screen.findByRole("dialog", { name: "Delete this entry?" })).getByRole(
        "button",
        { name: "Delete" },
      ),
    );
    expect(
      await screen.findByText("This entry changed in another tab. Reload to see the latest."),
    ).toBeInTheDocument();
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(2));
    expect(fetchSpy.mock.calls[1]![0]).toBe("/api/admin/education");
    expect(rows()).toHaveLength(3);
  });

  it("[EDU-037] after a 409 on delete Reload keeps the focus once the confirm dialog has closed", async () => {
    const user = userEvent.setup();
    fetchSpy
      .mockResolvedValueOnce(json(409, { error: { code: "version_conflict", message: "stale" } }))
      .mockResolvedValueOnce(json(200, list([entry(0, { version: 9 }), entry(1), entry(2)])));
    setup(list(), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog");
    await user.click(within(sheet).getByRole("button", { name: "Delete" }));
    await user.click(
      within(await screen.findByRole("dialog", { name: "Delete this entry?" })).getByRole(
        "button",
        { name: "Delete" },
      ),
    );
    const reload = await within(sheet).findByRole("button", { name: "Reload" });
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Delete this entry?" })).toBeNull(),
    );
    // Radix returns focus to the dialog's opener (Delete) after it closes; that must not take it from Reload.
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(reload).toHaveFocus();
  });

  it("[EDU-037] after a 409 on delete, Save still sends the version the form was loaded at (no silent overwrite)", async () => {
    const user = userEvent.setup();
    const conflict = () => json(409, { error: { code: "version_conflict", message: "stale" } });
    fetchSpy
      .mockResolvedValueOnce(conflict())
      .mockResolvedValueOnce(
        json(200, list([entry(0, { degree: "Renamed", version: 9 }), entry(1), entry(2)])),
      )
      .mockResolvedValueOnce(conflict())
      .mockImplementation(async () => json(200, entry(0, { degree: "Renamed", version: 9 })));
    setup(list(), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog");
    await user.click(within(sheet).getByRole("button", { name: "Delete" }));
    await user.click(
      within(await screen.findByRole("dialog", { name: "Delete this entry?" })).getByRole(
        "button",
        { name: "Delete" },
      ),
    );
    await within(sheet).findByRole("alert");
    await waitFor(() => expect(rows()[0]).toHaveTextContent("Renamed"));
    // The form still shows the data it was loaded with: saving it must not overwrite version 9.
    expect(within(sheet).getByLabelText("Degree")).toHaveValue(
      "BSc in Computer Science and Engineering",
    );
    await user.click(within(sheet).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(fetchSpy.mock.calls.length).toBeGreaterThanOrEqual(3));
    const [url, init] = fetchSpy.mock.calls[2]!;
    expect([url, (init as RequestInit).method]).toEqual([`/api/admin/education/${ids[0]}`, "PUT"]);
    expect(JSON.parse(String((init as RequestInit).body)).version).toBe(3);
  });

  it("[EDU-038] a dirty sheet asks the leave dialog on Cancel; Keep editing keeps the edits", async () => {
    const user = userEvent.setup();
    setup(list(), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog");
    await user.type(within(sheet).getByLabelText("Location"), "!");
    await user.click(within(sheet).getByRole("button", { name: "Cancel" }));
    expect(
      await screen.findByText(
        "You changed 1 field on this entry. If you leave now, those changes are lost.",
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(within(sheet).getByLabelText("Location")).toHaveValue("Lisbon, Portugal!");
    await user.click(within(sheet).getByRole("button", { name: "Cancel" }));
    await user.click(await screen.findByRole("button", { name: "Discard changes" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("[EDU-035] the logo row shows the stored logo, and Remove clears it so Save sends logoKey null", async () => {
    const user = userEvent.setup();
    const logoKey = "uploads/2026/00000000-0000-4000-8000-00000000a001-w256.webp";
    const withLogo = entry(0, {
      logoKey,
      logo: {
        url: "https://media.example/a-w128.webp",
        url2x: "https://media.example/a-w256.webp",
      },
    });
    fetchSpy.mockResolvedValue(json(200, { entry: { ...withLogo, logoKey: null, logo: null } }));
    setup(list([withLogo, entry(1)]), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog");
    const row = within(sheet).getByTestId("education-logo-row");
    expect(within(row).getByRole("img", { name: "Institution logo" })).toHaveAttribute(
      "src",
      "https://media.example/a-w256.webp",
    );
    expect(row).toHaveTextContent("Square SVG or PNG, at least 128 × 128.");
    await user.click(within(row).getByRole("button", { name: "Remove" }));
    expect(row).toHaveTextContent("No logo yet");
    await user.click(within(sheet).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
    expect(
      JSON.parse(String((fetchSpy.mock.calls[0]![1] as RequestInit).body)).education.logoKey,
    ).toBeNull();
  });

  it("[EDU-012] storage not configured disables Replace and links the storage settings", async () => {
    setup(list(undefined, { storageConfigured: false }), `?edit=${ids[0]}`);
    const sheet = await screen.findByRole("dialog");
    const row = within(sheet).getByTestId("education-logo-row");
    expect(within(row).getByRole("button", { name: "Replace" })).toBeDisabled();
    expect(within(sheet).getByRole("link", { name: "Configure Storage" })).toHaveAttribute(
      "href",
      "/admin/settings#storage",
    );
  });

  it("[EDU-085] the list and the open sheet have no axe violations", async () => {
    const { container } = setup();
    expect(await axe(container)).toHaveNoViolations();
    fireEvent.click(screen.getByRole("button", { name: "Edit Advanced React" }));
    await screen.findByRole("dialog");
    expect(await axe(document.body)).toHaveNoViolations();
  });
});
