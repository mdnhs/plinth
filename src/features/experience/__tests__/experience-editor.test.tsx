import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { LeaveDialog, useUnsavedChanges } from "@/features/admin-shell/client";
import type { ExperienceSnapshotRow } from "@/server/db/schema";
import { RasterizeSvgError } from "@/shared/lib/rasterize-svg";
import { Toaster, toast } from "@/shared/ui/toast";
import { TooltipProvider } from "@/shared/ui/tooltip";
import {
  ExperienceEditor,
  type ExperienceEditorProps,
} from "../components/admin/experience-editor";
import { emptyExperienceEditable, type AdminExperience } from "../schemas/experience";

const refresh = vi.fn();
const push = vi.fn();
const replace = vi.fn();
const pathname = "/admin/experience/00000000-0000-4000-8000-000000000000";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh, push, replace }),
  usePathname: () => pathname,
}));

const rasterize = vi.fn();
vi.mock("@/shared/lib/rasterize-svg", async (orig) => ({
  ...(await orig<typeof import("@/shared/lib/rasterize-svg")>()),
  rasterizeSvgToPng: (file: File) => rasterize(file),
}));

// The mobile layout (lg:hidden in the browser) is covered by experience-mobile.test.tsx; jsdom applies no CSS, so it
// is left out here and every query finds the desktop control.
vi.mock("../components/admin/mobile-experience-editor", () => ({
  MobileExperienceEditor: () => null,
}));

// The Tiptap editor is covered by RTE tests; here a textarea stands in for it.
vi.mock("@/shared/ui/rich-text-editor", () => ({
  RichTextEditor: ({ label }: { label: string }) => <textarea aria-label={label} />,
}));

const ID = "00000000-0000-4000-8000-000000000001";
const now = new Date("2026-12-05T12:00:00Z");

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
    skills: ["Next.js", "TypeScript", "Design Systems", "MCP"],
    ...over,
  };
}

function role(over: Partial<AdminExperience> = {}): AdminExperience {
  return {
    id: ID,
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

function setup(props: Partial<ExperienceEditorProps> = {}) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <TooltipProvider>
      {children}
      <LeaveDialog />
      <Toaster />
    </TooltipProvider>
  );
  return render(
    <ExperienceEditor
      role={role()}
      siteHost="alexrivera.dev"
      ownerName="Alex Rivera"
      skillPool={["React", "React Native", "Redux", "Node.js"]}
      now={now.toISOString()}
      {...props}
    />,
    { wrapper },
  );
}

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const saveBar = () => screen.getByTestId("experience-save-bar");

describe("ExperienceEditor (/admin/experience/[id])", () => {
  let fetchSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    refresh.mockClear();
    push.mockClear();
    replace.mockClear();
    rasterize.mockReset();
    useUnsavedChanges.getState().reset();
    act(() => toast.dismissAll());
    window.history.replaceState(null, "", "/");
    fetchSpy = vi.spyOn(globalThis, "fetch");
  });
  afterEach(() => fetchSpy.mockRestore());

  it("[EXP-034] the header shows the back link, Role · Company, the status and the live meta", () => {
    setup();
    expect(screen.getByRole("link", { name: "All experience" })).toHaveAttribute(
      "href",
      "/admin/experience",
    );
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Software Engineer · Kestrel Labs",
    );
    expect(screen.getByText("Live on the site · last published 2 days ago")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /View on site/ })).toHaveAttribute(
      "href",
      "/experience/kestrel-labs",
    );
    expect(screen.getByRole("button", { name: /More actions/ })).toBeInTheDocument();
  });

  it("[EXP-034] a new role is titled New experience with empty cards", () => {
    setup({ role: null });
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("New experience");
    expect(screen.getByText("Draft · never published")).toBeInTheDocument();
    expect(screen.getByLabelText("Role")).toHaveValue("");
    expect(screen.queryByRole("button", { name: /More actions/ })).toBeNull();
  });

  it("[EXP-035] Basics has the fields, and the End date is off with Present while current", () => {
    setup();
    for (const name of [
      "Role",
      "Company",
      "Location",
      "Employment type",
      "Start date",
      "End date",
    ]) {
      expect(screen.getByLabelText(name)).toBeInTheDocument();
    }
    const end = screen.getByLabelText("End date");
    expect(end).toBeDisabled();
    expect(end).toHaveValue("Present");
    expect(screen.getByText("Turned off while you work here.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("switch", { name: "I currently work here" }));
    expect(screen.getByLabelText("End date")).toBeEnabled();
    expect(screen.getByLabelText("Employment type")).toHaveValue("full-time");
    expect(
      within(screen.getByLabelText("Employment type"))
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["Full-time", "Part-time", "Contract", "Freelance", "Internship"]);
  });

  it("[EXP-035] the logo row shows initials, the helper, Replace and no Remove without a logo", () => {
    setup();
    const logo = screen.getByTestId("experience-logo-row");
    expect(within(logo).getByText("KL")).toBeInTheDocument();
    expect(logo).toHaveTextContent(
      "Square SVG or PNG, at least 128 × 128. Drop a file here or click Replace.",
    );
    expect(within(logo).getByRole("button", { name: "Replace" })).toBeInTheDocument();
    expect(within(logo).queryByRole("button", { name: "Remove" })).toBeNull();
  });

  it("[EXP-010] an SVG logo is rasterised and the PNG uploaded; the processed variant shows", async () => {
    const png = new File([new Uint8Array([137, 80, 78, 71])], "kestrel.png", { type: "image/png" });
    rasterize.mockResolvedValue(png);
    const xhrSend = vi.fn();
    class FakeXhr {
      upload: { onprogress?: (e: ProgressEvent) => void } = {};
      status = 200;
      onload?: () => void;
      open() {}
      setRequestHeader() {}
      send(body: unknown) {
        xhrSend(body);
        setTimeout(() => this.onload?.(), 0);
      }
    }
    vi.stubGlobal("XMLHttpRequest", FakeXhr);
    fetchSpy
      .mockResolvedValueOnce(
        json(200, { key: "uploads/2026/a.png", url: "https://r2.example/put", headers: {} }),
      )
      .mockResolvedValueOnce(
        json(200, {
          kind: "logo",
          key: "uploads/2026/a-w256.webp",
          variants: [
            { key: "uploads/2026/a-w128.webp", width: 128, height: 128 },
            { key: "uploads/2026/a-w256.webp", width: 256, height: 256 },
          ],
          width: 1024,
          height: 512,
        }),
      );
    setup();
    const input = screen.getByLabelText("Upload company logo") as HTMLInputElement;
    expect(input.accept).toContain("image/svg+xml");
    const svg = new File(["<svg/>"], "kestrel-labs-logo.svg", { type: "image/svg+xml" });
    fireEvent.change(input, { target: { files: [svg] } });
    await waitFor(() => expect(xhrSend).toHaveBeenCalledWith(png));
    expect(rasterize).toHaveBeenCalledWith(svg);
    const presign = JSON.parse(String((fetchSpy.mock.calls[0]![1] as RequestInit).body));
    expect(presign).toEqual({ contentType: "image/png", size: 4 });
    const logo = screen.getByTestId("experience-logo-row");
    await waitFor(() =>
      expect(within(logo).getByRole("img")).toHaveAttribute(
        "src",
        "https://media.example/uploads/2026/a-w128.webp",
      ),
    );
    expect(logo).toHaveTextContent("kestrel-labs-logo.svg");
    expect(within(logo).getByRole("button", { name: "Remove" })).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("[EXP-010] each rasteriser error shows its message in the logo field", async () => {
    setup();
    const input = screen.getByLabelText("Upload company logo");
    const codes = [
      "too_large",
      "not_an_image",
      "zero_size",
      "tainted_canvas",
      "timeout",
      "encode_failed",
    ] as const;
    for (const code of codes) {
      rasterize.mockRejectedValueOnce(new RasterizeSvgError(code, `Logo error ${code}`));
      fireEvent.change(input, {
        target: { files: [new File(["<svg/>"], "x.svg", { type: "image/svg+xml" })] },
      });
      expect(
        await within(screen.getByTestId("experience-logo-row")).findByText(`Logo error ${code}`),
      ).toBeInTheDocument();
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("[EXP-036] Summary counts to 180 and Details uses the rich text editor", () => {
    setup();
    expect(screen.getByText("24 / 180")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Summary"), { target: { value: "Short." } });
    expect(screen.getByText("6 / 180")).toBeInTheDocument();
    expect(screen.getByLabelText("Details")).toBeInTheDocument();
  });

  it("[EXP-036] skills: Enter adds, Backspace removes the last, × removes one, suggestions add", async () => {
    const user = userEvent.setup();
    setup();
    expect(screen.getByText("4 / 10")).toBeInTheDocument();
    const input = screen.getByLabelText("Skills & tools");
    await user.type(input, "Claude Code{Enter}");
    expect(screen.getByText("5 / 10")).toBeInTheDocument();
    await user.type(input, "{Backspace}");
    expect(screen.queryByText("Claude Code")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Remove MCP" }));
    expect(screen.getByText("3 / 10")).toBeInTheDocument();
    const suggestions = screen.getByTestId("experience-skill-suggestions");
    expect(
      within(suggestions)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual(["React", "React Native", "Redux"]);
    await user.click(within(suggestions).getByRole("button", { name: "Add React" }));
    expect(screen.getByRole("button", { name: "Remove React" })).toBeInTheDocument();
  });

  it("[EXP-036] the Detail page URL shows the host prefix, a valid check and the redirect helper", () => {
    setup();
    expect(screen.getByText("alexrivera.dev/experience/")).toBeInTheDocument();
    expect(screen.getByLabelText("Detail page URL")).toHaveValue("kestrel-labs");
    expect(
      screen.getByText("Generated from the company name. Old links keep working."),
    ).toBeInTheDocument();
    expect(screen.getByTestId("experience-slug-valid")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Detail page URL"), { target: { value: "Bad Slug" } });
    expect(screen.queryByTestId("experience-slug-valid")).toBeNull();
  });

  it("[EXP-037] the gallery shows the dropzone, the counter and numbered tiles with Cover on the first", () => {
    const photo = (n: number, caption: string) => ({
      id: `p${n}`,
      key: `uploads/2026/00000000-0000-4000-8000-00000000000${n}-w1600.webp`,
      variants: [
        {
          key: `uploads/2026/00000000-0000-4000-8000-00000000000${n}-w480.webp`,
          width: 480,
          height: 320,
        },
      ],
      width: 1600,
      height: 1067,
      caption,
    });
    setup({
      role: role({ editing: kestrel({ gallery: [photo(1, "Sprint planning"), photo(2, "")] }) }),
    });
    const gallery = screen.getByTestId("experience-gallery-card");
    expect(gallery).toHaveTextContent("Drop photos here, or click to browse");
    expect(gallery).toHaveTextContent("2 / 20");
    const tiles = within(gallery).getAllByTestId("gallery-item");
    expect(tiles).toHaveLength(2);
    expect(within(tiles[0]!).getByText("Cover")).toBeInTheDocument();
    expect(within(tiles[1]!).queryByText("Cover")).toBeNull();
    expect(
      within(tiles[1]!).getByRole("textbox", { name: "Caption for photo 2 of 2" }),
    ).toHaveAttribute("placeholder", "Add a caption…");
    expect(tiles[0]).toHaveAccessibleName("Photo 1 of 2, Sprint planning");
    expect(within(tiles[0]!).getByRole("button", { name: "Replace photo 1" })).toBeInTheDocument();
    expect(within(tiles[0]!).getByRole("button", { name: "Delete photo 1" })).toBeInTheDocument();
  });

  it("[EXP-038] a file over 5 MB becomes an Error tile without uploading", async () => {
    setup();
    const input = screen.getByLabelText("Upload photos");
    const big = new File([new Uint8Array(8.2 * 1024 * 1024)], "team.jpg", { type: "image/jpeg" });
    fireEvent.change(input, { target: { files: [big] } });
    const tile = await screen.findByTestId("gallery-item-error");
    expect(tile).toHaveTextContent("Upload failed · 8.2 MB");
    expect(tile).toHaveTextContent("Max 5 MB — try a smaller file");
    expect(within(tile).getByRole("button", { name: /Retry/ })).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("[EXP-038] a 21st photo is refused with a toast", async () => {
    const photos = Array.from({ length: 20 }, (_, i) => ({
      id: `p${i}`,
      key: `uploads/2026/00000000-0000-4000-8000-${String(i).padStart(12, "0")}-w1600.webp`,
      variants: [],
      width: 10,
      height: 10,
      caption: "",
    }));
    setup({ role: role({ editing: kestrel({ gallery: photos }) }) });
    fireEvent.change(screen.getByLabelText("Upload photos"), {
      target: { files: [new File([new Uint8Array(10)], "a.jpg", { type: "image/jpeg" })] },
    });
    expect(await screen.findByText("You can add up to 20 photos")).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("[EXP-038] deleting a photo removes it from the draft", () => {
    const photo = {
      id: "p1",
      key: "uploads/2026/00000000-0000-4000-8000-000000000001-w1600.webp",
      variants: [],
      width: 10,
      height: 10,
      caption: "",
    };
    setup({ role: role({ editing: kestrel({ gallery: [photo] }) }) });
    fireEvent.click(screen.getByRole("button", { name: "Delete photo 1" }));
    expect(screen.queryAllByTestId("gallery-item")).toHaveLength(0);
    expect(saveBar()).toHaveTextContent("1 field edited");
  });

  it("[EXP-038] photos reorder by keyboard and the first one becomes the cover", () => {
    const photo = (n: number, caption: string) => ({
      id: `p${n}`,
      key: `uploads/2026/00000000-0000-4000-8000-00000000000${n}-w1600.webp`,
      variants: [],
      width: 10,
      height: 10,
      caption,
    });
    setup({
      role: role({ editing: kestrel({ gallery: [photo(1, "First"), photo(2, "Second")] }) }),
    });
    const handle = screen.getByRole("button", { name: "Reorder photo 1" });
    fireEvent.keyDown(handle, { key: " " });
    fireEvent.keyDown(handle, { key: "ArrowRight" });
    fireEvent.keyDown(screen.getByRole("button", { name: "Reorder photo 2" }), { key: " " });
    const tiles = screen.getAllByTestId("gallery-item");
    expect(tiles[0]).toHaveAccessibleName("Photo 1 of 2, Second");
    expect(within(tiles[0]!).getByText("Cover")).toBeInTheDocument();
    expect(saveBar()).toHaveTextContent("1 field edited");
  });

  it("[EXP-012] without storage the dropzone, Upload photos and Replace are disabled with the Settings alert", () => {
    setup({ role: role({ storageConfigured: false, storagePublicBaseUrl: null }) });
    expect(screen.getByRole("link", { name: "Configure Storage" })).toHaveAttribute(
      "href",
      "/admin/settings#storage",
    );
    expect(screen.getByRole("button", { name: "Upload photos" })).toBeDisabled();
    expect(
      within(screen.getByTestId("experience-logo-row")).getByRole("button", { name: "Replace" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Replace image" })).toBeDisabled();
    expect(screen.getByLabelText("Upload photos")).toBeDisabled();
  });

  it("[EXP-039] Search & sharing: meta counters, derived placeholder and the share preview", () => {
    setup();
    const title = screen.getByLabelText("Meta title");
    expect(title).toHaveAttribute("placeholder", "Software Engineer at Kestrel Labs · Alex Rivera");
    expect(screen.getByText("0 / 60")).toBeInTheDocument();
    expect(screen.getByText("0 / 160")).toBeInTheDocument();
    expect(screen.getByText("Leave empty to use the summary.")).toBeInTheDocument();
    expect(screen.getByText("1200 × 630")).toBeInTheDocument();
    expect(screen.getByTestId("experience-og-card")).toHaveTextContent("ALEXRIVERA.DEV/EXPERIENCE");
    fireEvent.change(title, { target: { value: "Kestrel" } });
    expect(screen.getByText("7 / 60")).toBeInTheDocument();
  });

  it("[EXP-040] Visibility switches and the Danger zone delete dialog", async () => {
    const user = userEvent.setup();
    fetchSpy.mockResolvedValueOnce(json(200, { ok: true }));
    setup();
    const homepage = screen.getByRole("switch", { name: "Show on homepage" });
    expect(homepage).toBeChecked();
    await user.click(homepage);
    expect(homepage).not.toBeChecked();
    expect(screen.getByRole("switch", { name: "Show “View details” link" })).toBeChecked();
    await user.click(
      within(screen.getByTestId("experience-danger-zone")).getByRole("button", { name: "Delete" }),
    );
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Delete this role?");
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/admin/experience"));
  });

  it("[EXP-041] the live preview updates as the owner types without requests, and the device toggle switches", () => {
    setup();
    const preview = screen.getByTestId("experience-live-preview");
    fireEvent.change(screen.getByLabelText("Role"), { target: { value: "Staff Engineer" } });
    expect(preview).toHaveTextContent("Staff Engineer");
    expect(preview).toHaveTextContent("Aug 2026 – Present · Lisbon, Portugal");
    expect(within(preview).getByText("+1")).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Mobile preview" }));
    expect(screen.getByRole("button", { name: "Mobile preview" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("experience-preview-card")).toHaveAttribute("data-device", "mobile");
  });

  it("[EXP-041] Ready to publish marks met checks green and the rest amber", () => {
    setup();
    const ready = screen.getByTestId("experience-ready");
    const items = within(ready).getAllByRole("listitem");
    expect(
      items.map((i) => [
        i.querySelector("[data-slot=check-label]")?.textContent,
        i.getAttribute("data-met"),
      ]),
    ).toEqual([
      ["Role, company and start date", "true"],
      ["Summary fits in 2 lines (24/180)", "true"],
      ["Company logo uploaded", "false"],
      ["At least 3 skills", "true"],
      ["Details written", "false"],
      ["Gallery captions (0 of 0) — optional", "true"],
    ]);
  });

  it("[EXP-042] edits update the unsaved store and the SaveBar", () => {
    setup();
    fireEvent.change(screen.getByLabelText("Role"), { target: { value: "Staff Engineer" } });
    fireEvent.change(screen.getByLabelText("Location"), { target: { value: "Porto" } });
    expect(saveBar()).toHaveTextContent("Unsaved changes");
    expect(saveBar()).toHaveTextContent("2 fields edited");
    expect(useUnsavedChanges.getState().forms.experience?.dirtyCount).toBe(2);
  });

  it("[EXP-042] leaving while dirty asks Leave without saving? naming the role", async () => {
    setup();
    fireEvent.change(screen.getByLabelText("Role"), { target: { value: "Staff Engineer" } });
    fireEvent.click(screen.getByRole("link", { name: "All experience" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Leave without saving?");
    expect(dialog).toHaveTextContent(
      "You changed 1 field on this role. If you leave now, those changes are lost.",
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep editing" }));
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Role")).toHaveValue("Staff Engineer");
  });

  it("[EXP-042] Save draft sends the draft with the version", async () => {
    fetchSpy.mockResolvedValueOnce(
      json(200, {
        ...role({ hasDraft: true, version: 4 }),
        editing: kestrel({ role: "Staff Engineer" }),
      }),
    );
    setup();
    fireEvent.change(screen.getByLabelText("Role"), { target: { value: "Staff Engineer" } });
    fireEvent.click(within(saveBar()).getByRole("button", { name: "Save draft" }));
    await waitFor(() =>
      expect(fetchSpy).toHaveBeenCalledWith(
        `/api/admin/experience/${ID}/draft`,
        expect.objectContaining({ method: "PUT" }),
      ),
    );
    const body = JSON.parse(String((fetchSpy.mock.calls[0]![1] as RequestInit).body));
    expect(body.version).toBe(3);
    expect(body.experience.role).toBe("Staff Engineer");
    expect(await screen.findByText("Draft saved")).toBeInTheDocument();
  });

  it("[EXP-042] the first save of a new role creates it and opens its edit page", async () => {
    fetchSpy.mockResolvedValueOnce(json(201, role({ status: "draft", publishedAt: null })));
    setup({ role: null });
    fireEvent.change(screen.getByLabelText("Role"), { target: { value: "Engineer" } });
    fireEvent.click(within(saveBar()).getByRole("button", { name: "Save draft" }));
    await waitFor(() =>
      expect(fetchSpy).toHaveBeenCalledWith(
        "/api/admin/experience",
        expect.objectContaining({ method: "POST" }),
      ),
    );
    const body = JSON.parse(String((fetchSpy.mock.calls[0]![1] as RequestInit).body));
    expect(body.slug).toBeUndefined();
    expect(body.role).toBe("Engineer");
    // The URL becomes the role's edit page without remounting the editor (history.replaceState).
    await waitFor(() => expect(window.location.pathname).toBe(`/admin/experience/${ID}`));
    expect(replace).not.toHaveBeenCalled();
  });

  it("[EXP-043] an invalid field shows its error on blur", () => {
    setup();
    const location = screen.getByLabelText("Location");
    fireEvent.change(location, { target: { value: "x".repeat(81) } });
    fireEvent.blur(location);
    expect(location).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Keep the location under 80 characters")).toBeInTheDocument();
  });

  it("[EXP-043] publish is blocked with the failing checks listed and focus on the first invalid field", async () => {
    setup();
    fireEvent.change(screen.getByLabelText("Role"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Summary"), { target: { value: "" } });
    fireEvent.click(within(saveBar()).getByRole("button", { name: "Publish" }));
    const alert = (await screen.findAllByRole("alert")).find((a) =>
      a.textContent?.includes("before publishing"),
    )!;
    expect(alert).toHaveTextContent("Fix 2 fields before publishing");
    expect(alert).toHaveTextContent("Role is required");
    expect(alert).toHaveTextContent("Summary is required");
    await waitFor(() => expect(screen.getByLabelText("Role")).toHaveFocus());
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("[EXP-043] a 409 shows the conflict toast and keeps the edits", async () => {
    fetchSpy.mockResolvedValueOnce(
      json(409, { error: { code: "version_conflict", message: "stale" } }),
    );
    setup();
    fireEvent.change(screen.getByLabelText("Role"), { target: { value: "Staff Engineer" } });
    fireEvent.click(within(saveBar()).getByRole("button", { name: "Save draft" }));
    expect(
      await screen.findByText("This role changed in another tab. Reload to see the latest."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Role")).toHaveValue("Staff Engineer");
  });

  it("[EXP-043] a taken slug is shown on the Detail page URL field", async () => {
    fetchSpy.mockResolvedValueOnce(json(409, { error: { code: "slug_taken", message: "taken" } }));
    setup();
    fireEvent.change(screen.getByLabelText("Detail page URL"), { target: { value: "halcyon" } });
    fireEvent.click(within(saveBar()).getByRole("button", { name: "Save draft" }));
    expect(await screen.findByText("Another role already uses this URL")).toBeInTheDocument();
  });

  it("[EXP-043] offline disables saving", () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    setup();
    fireEvent.change(screen.getByLabelText("Role"), { target: { value: "Staff Engineer" } });
    act(() => {
      window.dispatchEvent(new Event("offline"));
    });
    expect(within(saveBar()).getByRole("button", { name: "Save draft" })).toBeDisabled();
    expect(within(saveBar()).getByRole("button", { name: "Publish" })).toBeDisabled();
    online.mockRestore();
  });

  it("[EXP-042] edits typed while a save is in flight are kept; version and baseline come from the response", async () => {
    let answer!: (r: Response) => void;
    fetchSpy.mockImplementationOnce(() => new Promise<Response>((r) => (answer = r)));
    setup();
    fireEvent.change(screen.getByLabelText("Role"), { target: { value: "Staff Engineer" } });
    fireEvent.click(within(saveBar()).getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
    // Typed during the save.
    fireEvent.change(screen.getByLabelText("Location"), { target: { value: "Porto" } });
    await act(async () => {
      answer(
        json(200, {
          ...role({ hasDraft: true, version: 4 }),
          editing: kestrel({ role: "Staff Engineer" }),
        }),
      );
    });
    expect(await screen.findByText("Draft saved")).toBeInTheDocument();
    expect(screen.getByLabelText("Location")).toHaveValue("Porto");
    expect(screen.getByLabelText("Role")).toHaveValue("Staff Engineer");
    expect(saveBar()).toHaveTextContent("1 field edited");
    fetchSpy.mockResolvedValueOnce(
      json(200, {
        ...role({ hasDraft: true, version: 5 }),
        editing: kestrel({ role: "Staff Engineer", location: "Porto" }),
      }),
    );
    fireEvent.click(within(saveBar()).getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(2));
    const body = JSON.parse(String((fetchSpy.mock.calls[1]![1] as RequestInit).body));
    expect(body.version).toBe(4);
    expect(body.experience.location).toBe("Porto");
  });

  it("[EXP-042] a new role whose publish fails after the create is not created twice", async () => {
    const created = role({ status: "draft", publishedAt: null, hasDraft: true, version: 1 });
    fetchSpy
      .mockResolvedValueOnce(json(201, created))
      .mockResolvedValueOnce(json(500, { error: { code: "internal", message: "boom" } }))
      .mockResolvedValueOnce(json(200, role({ version: 2 })));
    setup({ role: null });
    fireEvent.change(screen.getByLabelText("Role"), { target: { value: "Software Engineer" } });
    fireEvent.change(screen.getByLabelText("Company"), { target: { value: "Kestrel Labs" } });
    fireEvent.change(screen.getByLabelText("Start date"), { target: { value: "2026-08" } });
    fireEvent.click(screen.getByRole("switch", { name: "I currently work here" }));
    fireEvent.change(screen.getByLabelText("Summary"), { target: { value: "Own features." } });
    fireEvent.click(within(saveBar()).getByRole("button", { name: "Publish" }));
    expect(await screen.findByText("Couldn't save changes")).toBeInTheDocument();
    // The role exists now: the URL is its edit page and the editor knows it.
    expect(window.location.pathname).toBe(`/admin/experience/${ID}`);
    fireEvent.click(within(saveBar()).getByRole("button", { name: "Publish" }));
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(3));
    const urls = fetchSpy.mock.calls.map((c: unknown[]) => String(c[0]));
    expect(urls).toEqual([
      "/api/admin/experience",
      `/api/admin/experience/${ID}/publish`,
      `/api/admin/experience/${ID}/publish`,
    ]);
    window.history.replaceState(null, "", "/");
  });

  it("[EXP-043] Reload after a 409 refetches the role, keeps the owner's edits and the next save succeeds", async () => {
    const user = userEvent.setup();
    fetchSpy
      .mockResolvedValueOnce(json(409, { error: { code: "version_conflict", message: "stale" } }))
      .mockResolvedValueOnce(
        json(200, role({ hasDraft: true, version: 5, editing: kestrel({ location: "Remote" }) })),
      )
      .mockResolvedValueOnce(
        json(
          200,
          role({
            hasDraft: true,
            version: 6,
            editing: kestrel({ role: "Staff Engineer", location: "Remote" }),
          }),
        ),
      );
    setup();
    fireEvent.change(screen.getByLabelText("Role"), { target: { value: "Staff Engineer" } });
    fireEvent.click(within(saveBar()).getByRole("button", { name: "Save draft" }));
    expect(
      await screen.findByText("This role changed in another tab. Reload to see the latest."),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reload" }));
    await waitFor(() => expect(screen.getByLabelText("Location")).toHaveValue("Remote"));
    expect(fetchSpy.mock.calls[1]![0]).toBe(`/api/admin/experience/${ID}`);
    expect(screen.getByLabelText("Role")).toHaveValue("Staff Engineer");
    expect(saveBar()).toHaveTextContent("1 field edited");
    fireEvent.click(within(saveBar()).getByRole("button", { name: "Save draft" }));
    expect(await screen.findByText("Draft saved")).toBeInTheDocument();
    const body = JSON.parse(String((fetchSpy.mock.calls[2]![1] as RequestInit).body));
    expect(body.version).toBe(5);
    expect(body.experience).toMatchObject({ role: "Staff Engineer", location: "Remote" });
  });

  it("[EXP-042] Discard resets the unsaved edits without a request; with no edits it is disabled", async () => {
    const user = userEvent.setup();
    setup({ role: role({ hasDraft: true, draftUpdatedAt: new Date("2026-12-05T11:00:00Z") }) });
    expect(within(saveBar()).getByRole("button", { name: "Discard" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Role"), { target: { value: "Staff Engineer" } });
    await user.click(within(saveBar()).getByRole("button", { name: "Discard" }));
    expect(screen.getByLabelText("Role")).toHaveValue("Software Engineer");
    expect(within(saveBar()).getByRole("button", { name: "Discard" })).toBeDisabled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("[EXP-044] the ⋯ menu offers Discard draft only for a published role with a saved draft", async () => {
    const user = userEvent.setup();
    const menuItems = async () => {
      await user.click(screen.getByRole("button", { name: /More actions/ }));
      const names = within(await screen.findByRole("menu"))
        .getAllByRole("menuitem")
        .map((m) => m.textContent);
      await user.keyboard("{Escape}");
      return names;
    };
    const drafted = setup({ role: role({ hasDraft: true, editing: kestrel({ role: "Staff" }) }) });
    expect(await menuItems()).toContain("Discard draft");
    drafted.unmount();
    const clean = setup();
    expect(await menuItems()).not.toContain("Discard draft");
    clean.unmount();
    setup({ role: role({ status: "draft", publishedAt: null, hasDraft: true }) });
    expect(await menuItems()).not.toContain("Discard draft");
  });

  it("[EXP-044] Discard draft confirms, discards with the version and the form shows the published role", async () => {
    const user = userEvent.setup();
    fetchSpy.mockResolvedValueOnce(json(200, role({ version: 4 })));
    setup({
      role: role({
        hasDraft: true,
        editing: kestrel({ role: "Staff Engineer" }),
        draftUpdatedAt: new Date("2026-12-05T11:00:00Z"),
      }),
    });
    expect(screen.getByLabelText("Role")).toHaveValue("Staff Engineer");
    await user.click(screen.getByRole("button", { name: /More actions/ }));
    await user.click(await screen.findByRole("menuitem", { name: "Discard draft" }));
    const dialog = await screen.findByRole("dialog", { name: "Discard the saved draft?" });
    await user.click(within(dialog).getByRole("button", { name: "Discard draft" }));
    expect(await screen.findByText("Draft discarded")).toBeInTheDocument();
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe(`/api/admin/experience/${ID}/discard`);
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({ version: 3 });
    expect(screen.getByLabelText("Role")).toHaveValue("Software Engineer");
    expect(saveBar()).toHaveTextContent("Published");
    expect(saveBar()).not.toHaveTextContent("Draft");
  });

  it("[EXP-044] a 409 on Discard draft offers Reload, which refetches the role", async () => {
    const user = userEvent.setup();
    fetchSpy
      .mockResolvedValueOnce(json(409, { error: { code: "version_conflict", message: "stale" } }))
      .mockResolvedValueOnce(
        json(200, role({ hasDraft: true, version: 7, editing: kestrel({ role: "Lead" }) })),
      );
    setup({ role: role({ hasDraft: true, editing: kestrel({ role: "Staff Engineer" }) }) });
    await user.click(screen.getByRole("button", { name: /More actions/ }));
    await user.click(await screen.findByRole("menuitem", { name: "Discard draft" }));
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Discard draft" }),
    );
    expect(
      await screen.findByText("This role changed in another tab. Reload to see the latest."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Role")).toHaveValue("Staff Engineer");
    await user.click(screen.getByRole("button", { name: "Reload" }));
    await waitFor(() => expect(screen.getByLabelText("Role")).toHaveValue("Lead"));
    expect(fetchSpy.mock.calls[1]![0]).toBe(`/api/admin/experience/${ID}`);
  });

  it("[EXP-038] an upload Error tile can be removed", async () => {
    setup();
    const big = new File([new Uint8Array(8.2 * 1024 * 1024)], "team.jpg", { type: "image/jpeg" });
    fireEvent.change(screen.getByLabelText("Upload photos"), { target: { files: [big] } });
    const tile = await screen.findByTestId("gallery-item-error");
    fireEvent.click(within(tile).getByRole("button", { name: "Remove failed upload team.jpg" }));
    expect(screen.queryByTestId("gallery-item-error")).toBeNull();
  });

  it("[EXP-041] two editors on one page get distinct Ready to publish ids", () => {
    setup();
    setup();
    const ids = screen
      .getAllByTestId("experience-ready")
      .map((el) => el.getAttribute("aria-labelledby"));
    expect(ids[0]).toBeTruthy();
    expect(new Set(ids).size).toBe(2);
  });

  it("[EXP-034] newer server data for the role (a refresh, a revisit) replaces a clean form but never unsaved edits", () => {
    const view = setup();
    const rerender = (r: AdminExperience) =>
      view.rerender(
        <ExperienceEditor
          role={r}
          siteHost="alexrivera.dev"
          ownerName="Alex Rivera"
          skillPool={[]}
          now={now.toISOString()}
        />,
      );
    rerender(role({ version: 4, editing: kestrel({ location: "Remote" }) }));
    expect(screen.getByLabelText("Location")).toHaveValue("Remote");
    fireEvent.change(screen.getByLabelText("Role"), { target: { value: "Staff Engineer" } });
    rerender(role({ version: 5, editing: kestrel({ location: "Porto" }) }));
    expect(screen.getByLabelText("Role")).toHaveValue("Staff Engineer");
    expect(screen.getByLabelText("Location")).toHaveValue("Remote");
  });

  it("[EXP-085] every control is labelled and the editor has no axe violations", async () => {
    const { container } = setup();
    expect(screen.getByLabelText("Summary")).toHaveAttribute("aria-describedby");
    expect(await axe(container)).toHaveNoViolations();
  });
});
