import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { LeaveDialog, useUnsavedChanges } from "@/features/admin-shell/client";
import type { ProjectSnapshotRow } from "@/server/db/schema";
import { Toaster, toast } from "@/shared/ui/toast";
import { TooltipProvider } from "@/shared/ui/tooltip";
import { ProjectEditor, type ProjectEditorProps } from "../components/admin/project-editor";
import { emptyProjectEditable, type AdminProject } from "../schemas/project";

const refresh = vi.fn();
const push = vi.fn();
const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh, push, replace }),
  usePathname: () => "/admin/projects/x",
}));

// The Tiptap editor is covered by RTE tests; here a textarea stands in for it.
// The mobile editor (lg:hidden in the browser) is covered by project-mobile.test.tsx; jsdom applies no CSS.
vi.mock("../components/admin/mobile-project-editor", () => ({ MobileProjectEditor: () => null }));
vi.mock("@/shared/ui/rich-text-editor", () => ({
  RichTextEditor: ({ label }: { label: string }) => <textarea aria-label={label} />,
}));

const ID = "00000000-0000-4000-8000-000000000001";
const now = new Date("2026-12-06T12:00:00Z");
const COVER = "uploads/2026/00000000-0000-4000-8000-0000000000c1-w1600.webp";

function skyvoya(over: Partial<ProjectSnapshotRow> = {}): ProjectSnapshotRow {
  return {
    ...emptyProjectEditable(),
    slug: "skyvoya",
    name: "Skyvoya",
    role: "Frontend Lead",
    category: "Client project",
    year: 2025,
    liveUrl: "https://skyvoya.app",
    coverKey: COVER,
    coverVariants: [
      { key: COVER.replace("-w1600", "-w480"), width: 480, height: 320 },
      { key: COVER, width: 1600, height: 1067 },
    ],
    summary:
      "An accessible, high-performance airline booking website built with Next.js and Tailwind CSS.",
    impact: "+25% user engagement",
    stack: ["Next.js", "Tailwind CSS", "TypeScript", "Accessibility"],
    ...over,
  };
}

function project(over: Partial<AdminProject> = {}): AdminProject {
  return {
    id: ID,
    status: "published",
    editing: skyvoya(),
    published: skyvoya(),
    hasDraft: false,
    version: 3,
    position: 0,
    publishedAt: new Date("2026-12-04T12:00:00Z"),
    draftUpdatedAt: null,
    updatedAt: new Date("2026-12-04T12:00:00Z"),
    storagePublicBaseUrl: "https://media.example",
    storageConfigured: true,
    ...over,
  };
}

function setup(props: Partial<ProjectEditorProps> = {}) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <TooltipProvider>
      {children}
      <LeaveDialog />
      <Toaster />
    </TooltipProvider>
  );
  return render(
    <ProjectEditor
      project={project()}
      siteHost="alexrivera.dev"
      ownerName="Alex Rivera"
      stackPool={["Zustand", "React Query", "Framer Motion", "Next.js"]}
      categories={["Web apps", "Client project", "Plugins"]}
      featuredOthers={1}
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

const saveBar = () => screen.getByTestId("project-save-bar");

class FakeXhr {
  upload: { onprogress?: (e: ProgressEvent) => void } = {};
  status = 200;
  onload?: () => void;
  open() {}
  setRequestHeader() {}
  send() {
    setTimeout(() => this.onload?.(), 0);
  }
}

describe("ProjectEditor (/admin/projects/[id])", () => {
  let fetchSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    refresh.mockClear();
    push.mockClear();
    replace.mockClear();
    useUnsavedChanges.getState().reset();
    act(() => toast.dismissAll());
    window.history.replaceState(null, "", "/");
    fetchSpy = vi.spyOn(globalThis, "fetch");
  });
  afterEach(() => {
    fetchSpy.mockRestore();
    vi.unstubAllGlobals();
  });

  it("[PRJ-037] the header shows the back link, the name, the status, the live meta and View on site", () => {
    setup();
    expect(screen.getByRole("link", { name: "All projects" })).toHaveAttribute(
      "href",
      "/admin/projects",
    );
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Skyvoya");
    expect(screen.getByText("Live on the site · last published 2 days ago")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /View on site/ })).toHaveAttribute(
      "href",
      "/projects/skyvoya",
    );
    expect(screen.getByRole("button", { name: "More actions for Skyvoya" })).toBeInTheDocument();
  });

  it("[PRJ-037] a new project is titled New project, never published, with View on site off", () => {
    setup({ project: null, storage: { configured: true, publicBaseUrl: null } });
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("New project");
    expect(screen.getByText("Draft · never published")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /View on site/ })).toBeDisabled();
    expect(screen.queryByTestId("project-danger-zone")).toBeNull();
  });

  it("[PRJ-038] Basics has the fields with their icons and helpers", () => {
    setup();
    const card = screen.getByTestId("project-basics-card");
    expect(within(card).getByLabelText("Project name")).toHaveValue("Skyvoya");
    expect(within(card).getByLabelText("Your role")).toHaveValue("Frontend Lead");
    expect(within(card).getByLabelText("Live site")).toHaveValue("https://skyvoya.app");
    expect(within(card).getByLabelText("Type")).toHaveValue("Client project");
    expect(within(card).getByLabelText("Year")).toHaveValue("2025");
    expect(within(card).getByLabelText("Source code")).toHaveAttribute("placeholder", "Private");
    expect(card).toHaveTextContent("Leave as Private to hide the GitHub button.");
    expect(within(card).getByRole("switch", { name: "Featured on homepage" })).toBeInTheDocument();
    expect(card).toHaveTextContent("Keeps it in the first 4 of Proof of Work.");
    const cover = screen.getByTestId("project-cover-row");
    expect(cover).toHaveTextContent(
      "Cover for the case study and the project card. 3:2, at least 1600 px wide. Drop a file here or click Replace.",
    );
    expect(within(cover).getByRole("button", { name: "Remove" })).toBeInTheDocument();
    expect(within(cover).getByRole("button", { name: "Replace" })).toBeInTheDocument();
  });

  it("[PRJ-038] the Type select lists the used categories and New category… turns it into a text input", async () => {
    const user = userEvent.setup();
    setup();
    const select = screen.getByLabelText("Type");
    expect(
      within(select)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["No type", "Web apps", "Client project", "Plugins", "New category…"]);
    await user.selectOptions(select, "New category…");
    const input = screen.getByRole("textbox", { name: "Type" });
    expect(input).toHaveFocus();
    await user.type(input, "Open source");
    expect(saveBar()).toHaveTextContent("1 field edited");
  });

  it("[PRJ-038] a Type error is shown under the select and described by it", async () => {
    fetchSpy.mockResolvedValueOnce(
      json(400, {
        error: {
          code: "validation_failed",
          message: "Invalid",
          issues: [{ path: ["category"], message: "Use 30 characters or fewer" }],
        },
      }),
    );
    setup();
    fireEvent.change(screen.getByLabelText("Your role"), { target: { value: "Lead" } });
    fireEvent.click(within(saveBar()).getByRole("button", { name: "Save draft" }));
    const select = screen.getByLabelText("Type");
    await waitFor(() => expect(select).toHaveAttribute("aria-invalid", "true"));
    expect(select).toHaveAccessibleDescription("Use 30 characters or fewer");
  });

  it("[PRJ-038] the year field keeps 4 digits only", () => {
    setup();
    const year = screen.getByLabelText("Year");
    fireEvent.change(year, { target: { value: "20a26x9" } });
    expect(year).toHaveValue("2026");
  });

  it("[PRJ-038] a helper warns when more than 4 projects are featured", () => {
    setup({ featuredOthers: 4 });
    expect(screen.queryByText(/More than 4 projects are featured/)).toBeNull();
    fireEvent.click(screen.getByRole("switch", { name: "Featured on homepage" }));
    expect(
      screen.getByText("More than 4 projects are featured; the first 4 in order are shown."),
    ).toBeInTheDocument();
  });

  it("[PRJ-038] a cover is uploaded as kind cover and the processed variant shows", async () => {
    vi.stubGlobal("XMLHttpRequest", FakeXhr);
    fetchSpy
      .mockResolvedValueOnce(
        json(200, { key: "uploads/2026/b.png", url: "https://r2.example/put", headers: {} }),
      )
      .mockResolvedValueOnce(
        json(200, {
          kind: "cover",
          key: "uploads/2026/b-w1600.webp",
          variants: [
            { key: "uploads/2026/b-w480.webp", width: 480, height: 320 },
            { key: "uploads/2026/b-w1600.webp", width: 1600, height: 1067 },
          ],
          width: 2400,
          height: 1600,
        }),
      );
    setup({ project: project({ editing: skyvoya({ coverKey: null, coverVariants: [] }) }) });
    const file = new File([new Uint8Array([137, 80, 78, 71])], "skyvoya-flight-results.png", {
      type: "image/png",
    });
    fireEvent.change(screen.getByLabelText("Upload cover image"), { target: { files: [file] } });
    const row = screen.getByTestId("project-cover-row");
    await waitFor(() =>
      expect(within(row).getByRole("img", { name: "Cover image" })).toHaveAttribute(
        "src",
        "https://media.example/uploads/2026/b-w480.webp",
      ),
    );
    expect(row).toHaveTextContent("skyvoya-flight-results.png");
    expect(JSON.parse(String((fetchSpy.mock.calls[1]![1] as RequestInit).body))).toEqual({
      key: "uploads/2026/b.png",
      kind: "cover",
    });
    expect(fetchSpy.mock.calls[1]![0]).toBe("/api/admin/projects/media/process");
  });

  it("[PRJ-010] a cover under 1600 px wide is refused with the server's message", async () => {
    vi.stubGlobal("XMLHttpRequest", FakeXhr);
    fetchSpy
      .mockResolvedValueOnce(
        json(200, { key: "uploads/2026/c.png", url: "https://r2.example/put", headers: {} }),
      )
      .mockResolvedValueOnce(
        json(400, {
          error: { code: "invalid_media", message: "Use an image at least 1600 px wide" },
        }),
      );
    setup({ project: project({ editing: skyvoya({ coverKey: null, coverVariants: [] }) }) });
    const file = new File([new Uint8Array([137, 80, 78, 71])], "small.png", { type: "image/png" });
    fireEvent.change(screen.getByLabelText("Upload cover image"), { target: { files: [file] } });
    const row = screen.getByTestId("project-cover-row");
    expect(await within(row).findByRole("alert")).toHaveTextContent(
      "Use an image at least 1600 px wide",
    );
    expect(saveBar()).not.toHaveTextContent("Unsaved changes");
  });

  it("[PRJ-012] without storage the cover Replace, the dropzone and Upload photos are off with the Settings alert", () => {
    setup({ project: project({ storageConfigured: false }) });
    expect(screen.getByRole("link", { name: "Configure Storage" })).toHaveAttribute(
      "href",
      "/admin/settings#storage",
    );
    expect(
      within(screen.getByTestId("project-cover-row")).getByRole("button", { name: "Replace" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Upload photos" })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Replace image/ })).toBeDisabled();
  });

  it("[PRJ-039] Content: summary counter, impact helper, details, stack chips with suggestions and the slug", async () => {
    const user = userEvent.setup();
    setup();
    const card = screen.getByTestId("project-content-card");
    expect(card).toHaveTextContent("92 / 180");
    expect(card).toHaveTextContent(
      "Shown collapsed on the card — keep it to 2 lines (≈180 characters).",
    );
    expect(within(card).getByLabelText("Impact")).toHaveValue("+25% user engagement");
    expect(card).toHaveTextContent(
      "One line. Shown in the Impact column and as a green pill on the card.",
    );
    expect(within(card).getByLabelText("Details")).toBeInTheDocument();
    expect(card).toHaveTextContent("4 / 10");
    const suggestions = screen.getByTestId("project-stack-suggestions");
    expect(
      within(suggestions)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual(["Zustand", "React Query", "Framer Motion"]);
    await user.click(within(suggestions).getByRole("button", { name: /Zustand/ }));
    expect(card).toHaveTextContent("5 / 10");
    expect(card).toHaveTextContent("alexrivera.dev/projects/");
    expect(within(card).getByLabelText("Detail page URL")).toHaveValue("skyvoya");
    expect(screen.getByTestId("project-slug-valid")).toBeInTheDocument();
    expect(card).toHaveTextContent(
      "Generated from the project name. Changing it breaks old links.",
    );
  });

  it("[PRJ-040] the gallery card is the shared editor with its counter and footnote", () => {
    setup();
    const card = screen.getByTestId("project-gallery-card");
    expect(card).toHaveTextContent("Screenshots shown under the case study. Drag to reorder.");
    expect(card).toHaveTextContent("0 / 20");
    expect(within(card).getByRole("button", { name: "Upload photos" })).toBeEnabled();
    expect(card).toHaveTextContent(
      "Captions appear under each photo in the lightbox and are read by screen readers.",
    );
  });

  it("[PRJ-041] Search & sharing: counters, the derived title placeholder and the share preview host", () => {
    setup();
    const card = screen.getByTestId("project-sharing-card");
    expect(within(card).getByLabelText("Meta title")).toHaveAttribute(
      "placeholder",
      "Skyvoya — An accessible · Alex Rivera",
    );
    expect(card).toHaveTextContent("0 / 60");
    expect(card).toHaveTextContent("0 / 160");
    expect(card).toHaveTextContent("Leave empty to use the summary.");
    expect(within(card).getByTestId("project-og-card")).toHaveTextContent(
      /alexrivera\.dev\/projects/i,
    );
    expect(card).toHaveTextContent("1200 × 630");
  });

  it("[PRJ-042] Visibility switches and the Danger zone delete dialog", async () => {
    const user = userEvent.setup();
    setup();
    const card = screen.getByTestId("project-visibility-card");
    expect(card).toHaveTextContent("Appears in Proof of Work and on the All projects page.");
    expect(card).toHaveTextContent("Turn off to show the card only, without a details page.");
    await user.click(within(card).getByRole("switch", { name: "Show case study page" }));
    expect(saveBar()).toHaveTextContent("1 field edited");
    const danger = screen.getByTestId("project-danger-zone");
    expect(danger).toHaveTextContent(
      "Delete this projectRemoves it from the site and the admin. You’ll be asked to confirm.",
    );
    await user.click(within(danger).getByRole("button", { name: "Delete" }));
    expect(await screen.findByRole("dialog")).toHaveTextContent("Delete this project?");
  });

  it("[PRJ-043] the live preview updates as the owner types without requests", async () => {
    const user = userEvent.setup();
    setup();
    const card = screen.getByTestId("project-preview-card");
    expect(card).toHaveTextContent("Skyvoya");
    expect(card).toHaveTextContent("Frontend Lead · 2025");
    expect(card).toHaveTextContent("skyvoya.app · +25% user engagement");
    expect(card).toHaveTextContent("Next.jsTailwind CSSTypeScript+1");
    fireEvent.change(screen.getByLabelText("Project name"), { target: { value: "Skyvoya 2" } });
    expect(card).toHaveTextContent("Skyvoya 2");
    expect(fetchSpy).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Mobile preview" }));
    expect(card).toHaveAttribute("data-device", "mobile");
    expect(screen.getByText("Updates as you type")).toBeInTheDocument();
  });

  it("[PRJ-043] Ready to publish marks the met checks and the open ones", () => {
    setup({ project: project({ editing: skyvoya({ stack: ["Next.js"] }) }) });
    const ready = screen.getByTestId("project-ready");
    expect(ready).toHaveTextContent("Name, role and year");
    expect(ready).toHaveTextContent("Summary fits in 2 lines (92/180)");
    expect(ready).toHaveTextContent("Cover image uploaded");
    expect(ready).toHaveTextContent("At least 3 stack items");
    expect(ready).toHaveTextContent("Case study written");
    expect(ready).toHaveTextContent("Gallery captions (0 of 0) — optional");
  });

  it("[PRJ-044] edits update the unsaved store and the SaveBar; leaving asks Leave without saving?", async () => {
    setup();
    fireEvent.change(screen.getByLabelText("Project name"), { target: { value: "Skyvoya 2" } });
    fireEvent.change(screen.getByLabelText("Impact"), { target: { value: "+30%" } });
    expect(saveBar()).toHaveTextContent("Unsaved changes");
    expect(saveBar()).toHaveTextContent("2 fields edited");
    fireEvent.click(screen.getByRole("link", { name: "All projects" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Leave without saving?");
    expect(dialog).toHaveTextContent(
      "You changed 2 fields on this project. If you leave now, those changes are lost.",
    );
  });

  it("[PRJ-044] Save draft sends the draft with the version", async () => {
    fetchSpy.mockResolvedValueOnce(
      json(200, { ...project({ hasDraft: true, version: 4 }), editing: skyvoya({ name: "Sky" }) }),
    );
    setup();
    fireEvent.change(screen.getByLabelText("Project name"), { target: { value: "Sky" } });
    fireEvent.click(within(saveBar()).getByRole("button", { name: "Save draft" }));
    await waitFor(() =>
      expect(fetchSpy).toHaveBeenCalledWith(
        `/api/admin/projects/${ID}/draft`,
        expect.objectContaining({ method: "PUT" }),
      ),
    );
    const body = JSON.parse(String((fetchSpy.mock.calls[0]![1] as RequestInit).body));
    expect(body).toMatchObject({ version: 3, project: { name: "Sky" } });
    expect(await screen.findByText("Draft saved")).toBeInTheDocument();
  });

  it("[PRJ-044] the first save of a new project creates it and opens its edit page in place", async () => {
    fetchSpy.mockResolvedValueOnce(json(201, project({ status: "draft", publishedAt: null })));
    setup({ project: null, storage: { configured: true, publicBaseUrl: null } });
    fireEvent.change(screen.getByLabelText("Project name"), { target: { value: "Skyvoya" } });
    fireEvent.click(within(saveBar()).getByRole("button", { name: "Save draft" }));
    await waitFor(() =>
      expect(fetchSpy).toHaveBeenCalledWith(
        "/api/admin/projects",
        expect.objectContaining({ method: "POST" }),
      ),
    );
    const body = JSON.parse(String((fetchSpy.mock.calls[0]![1] as RequestInit).body));
    expect(body.slug).toBeUndefined();
    expect(body.name).toBe("Skyvoya");
    await waitFor(() => expect(window.location.pathname).toBe(`/admin/projects/${ID}`));
    expect(replace).not.toHaveBeenCalled();
  });

  it("[PRJ-044] publishing a new project without a cover is blocked before any request", async () => {
    setup({ project: null, storage: { configured: true, publicBaseUrl: null } });
    fireEvent.change(screen.getByLabelText("Project name"), { target: { value: "Skyvoya" } });
    fireEvent.change(screen.getByLabelText("Your role"), { target: { value: "Frontend Lead" } });
    fireEvent.change(screen.getByLabelText("Year"), { target: { value: "2025" } });
    fireEvent.change(screen.getByLabelText("Summary"), { target: { value: "A booking site." } });
    fireEvent.click(within(saveBar()).getByRole("button", { name: "Publish" }));
    // Without a cover the publish is blocked before any request.
    expect(await screen.findByText("Fix 1 field before publishing")).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("[PRJ-044] after a create, a failed publish keeps the project: the next publish goes to it", async () => {
    const created = project({ status: "draft", publishedAt: null, hasDraft: true, version: 1 });
    setup({ project: null, storage: { configured: true, publicBaseUrl: "https://media.example" } });
    fireEvent.change(screen.getByLabelText("Project name"), { target: { value: "Skyvoya" } });
    fireEvent.change(screen.getByLabelText("Your role"), { target: { value: "Frontend Lead" } });
    fireEvent.change(screen.getByLabelText("Year"), { target: { value: "2025" } });
    fireEvent.change(screen.getByLabelText("Summary"), { target: { value: "A booking site." } });
    // The cover is set through an upload.
    vi.stubGlobal("XMLHttpRequest", FakeXhr);
    fetchSpy
      .mockResolvedValueOnce(
        json(200, { key: "uploads/2026/d.png", url: "https://r2.example/put", headers: {} }),
      )
      .mockResolvedValueOnce(
        json(200, { kind: "cover", key: COVER, variants: [], width: 1600, height: 1067 }),
      )
      .mockResolvedValueOnce(json(201, created))
      .mockResolvedValueOnce(json(500, { error: { code: "internal", message: "boom" } }))
      .mockResolvedValueOnce(json(200, project({ version: 2 })));
    fireEvent.change(screen.getByLabelText("Upload cover image"), {
      target: { files: [new File([new Uint8Array([1])], "c.png", { type: "image/png" })] },
    });
    await waitFor(() => expect(screen.getByTestId("project-cover-row")).toHaveTextContent("c.png"));
    fireEvent.click(within(saveBar()).getByRole("button", { name: "Publish" }));
    expect(await screen.findByText("Couldn't save changes")).toBeInTheDocument();
    expect(window.location.pathname).toBe(`/admin/projects/${ID}`);
    fireEvent.click(within(saveBar()).getByRole("button", { name: "Publish" }));
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(5));
    expect(fetchSpy.mock.calls.slice(2).map((c: unknown[]) => String(c[0]))).toEqual([
      "/api/admin/projects",
      `/api/admin/projects/${ID}/publish`,
      `/api/admin/projects/${ID}/publish`,
    ]);
  });

  it("[PRJ-044] edits typed while a save is in flight are kept; the next save sends the new version", async () => {
    let answer!: (r: Response) => void;
    fetchSpy.mockImplementationOnce(() => new Promise<Response>((r) => (answer = r)));
    setup();
    fireEvent.change(screen.getByLabelText("Project name"), { target: { value: "Sky" } });
    fireEvent.click(within(saveBar()).getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
    // A second click during the save sends nothing.
    fireEvent.click(within(saveBar()).getByRole("button", { name: "Save draft" }));
    fireEvent.change(screen.getByLabelText("Impact"), { target: { value: "+30%" } });
    await act(async () => {
      answer(
        json(200, {
          ...project({ hasDraft: true, version: 4 }),
          editing: skyvoya({ name: "Sky" }),
        }),
      );
    });
    expect(await screen.findByText("Draft saved")).toBeInTheDocument();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("Impact")).toHaveValue("+30%");
    expect(saveBar()).toHaveTextContent("1 field edited");
    fetchSpy.mockResolvedValueOnce(
      json(200, {
        ...project({ hasDraft: true, version: 5 }),
        editing: skyvoya({ name: "Sky", impact: "+30%" }),
      }),
    );
    fireEvent.click(within(saveBar()).getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(2));
    const body = JSON.parse(String((fetchSpy.mock.calls[1]![1] as RequestInit).body));
    expect(body.version).toBe(4);
    expect(body.project.impact).toBe("+30%");
  });

  it("[PRJ-044] when only the cover is missing, a blocked publish marks Replace invalid and focuses it", async () => {
    setup({ project: project({ editing: skyvoya({ coverKey: null, coverVariants: [] }) }) });
    fireEvent.click(within(saveBar()).getByRole("button", { name: "Publish" }));
    expect(await screen.findByText("Fix 1 field before publishing")).toBeInTheDocument();
    const replace = within(screen.getByTestId("project-cover-row")).getByRole("button", {
      name: /Replace/,
    });
    expect(replace).toHaveAttribute("aria-invalid", "true");
    await waitFor(() => expect(replace).toHaveFocus());
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("[PRJ-044] publish is blocked with the failing checks listed and focus on the first invalid field", async () => {
    setup();
    fireEvent.change(screen.getByLabelText("Your role"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Summary"), { target: { value: "" } });
    fireEvent.click(within(saveBar()).getByRole("button", { name: "Publish" }));
    const alert = (await screen.findAllByRole("alert")).find((a) =>
      a.textContent?.includes("before publishing"),
    )!;
    expect(alert).toHaveTextContent("Fix 2 fields before publishing");
    expect(alert).toHaveTextContent("Your role is required");
    expect(alert).toHaveTextContent("Summary is required");
    await waitFor(() => expect(screen.getByLabelText("Your role")).toHaveFocus());
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("[PRJ-044] a 409 keeps the edits; Reload refetches and the next save uses the new version", async () => {
    const user = userEvent.setup();
    fetchSpy
      .mockResolvedValueOnce(json(409, { error: { code: "version_conflict", message: "stale" } }))
      .mockResolvedValueOnce(
        json(200, project({ hasDraft: true, version: 5, editing: skyvoya({ impact: "+40%" }) })),
      )
      .mockResolvedValueOnce(
        json(200, project({ hasDraft: true, version: 6, editing: skyvoya({ name: "Sky" }) })),
      );
    setup();
    fireEvent.change(screen.getByLabelText("Project name"), { target: { value: "Sky" } });
    fireEvent.click(within(saveBar()).getByRole("button", { name: "Save draft" }));
    expect(
      await screen.findByText("This project changed in another tab. Reload to see the latest."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Project name")).toHaveValue("Sky");
    await user.click(screen.getByRole("button", { name: "Reload" }));
    await waitFor(() => expect(screen.getByLabelText("Impact")).toHaveValue("+40%"));
    expect(screen.getByLabelText("Project name")).toHaveValue("Sky");
    fireEvent.click(within(saveBar()).getByRole("button", { name: "Save draft" }));
    expect(await screen.findByText("Draft saved")).toBeInTheDocument();
    const body = JSON.parse(String((fetchSpy.mock.calls[2]![1] as RequestInit).body));
    expect(body.version).toBe(5);
  });

  it("[PRJ-044] a taken slug is shown on the Detail page URL field", async () => {
    fetchSpy.mockResolvedValueOnce(json(409, { error: { code: "slug_taken", message: "taken" } }));
    setup();
    fireEvent.change(screen.getByLabelText("Detail page URL"), { target: { value: "tripwell" } });
    fireEvent.click(within(saveBar()).getByRole("button", { name: "Save draft" }));
    expect(await screen.findByText("Another project already uses this URL")).toBeInTheDocument();
  });

  it("[PRJ-044] offline disables saving", () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    setup();
    fireEvent.change(screen.getByLabelText("Project name"), { target: { value: "Sky" } });
    act(() => {
      window.dispatchEvent(new Event("offline"));
    });
    expect(within(saveBar()).getByRole("button", { name: "Save draft" })).toBeDisabled();
    expect(within(saveBar()).getByRole("button", { name: "Publish" })).toBeDisabled();
    online.mockRestore();
  });

  it("allows choosing, changing, and removing a hover background pattern", async () => {
    const user = userEvent.setup();
    setup({ project: null });
    const row = screen.getByTestId("project-pattern-row");
    expect(row).toHaveTextContent("Default hover background");

    await user.click(within(row).getByRole("button", { name: "Choose" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByRole("searchbox"), "arctic");
    const arcticBtn = dialog.querySelector('[data-pattern="arctic"]') as HTMLButtonElement;
    expect(arcticBtn).toBeTruthy();
    await user.click(arcticBtn);
    await user.click(within(dialog).getByRole("button", { name: "Apply" }));

    expect(row).toHaveTextContent("Arctic");
    expect(saveBar()).toHaveTextContent("1 field edited");

    await user.click(within(row).getByRole("button", { name: "Remove" }));
    expect(row).toHaveTextContent("Default hover background");
  });

  it("[PRJ-085] every control is labelled and the editor has no axe violations", async () => {
    const { container } = setup();
    expect(await axe(container)).toHaveNoViolations();
  });
});
