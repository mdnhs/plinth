import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { LeaveDialog, useUnsavedChanges } from "@/features/admin-shell/client";
import { Toaster } from "@/shared/ui/toast";
import { TooltipProvider } from "@/shared/ui/tooltip";
import { BACK_GUARD, PageEditor } from "../components/admin/page-editor";
import { PagesAdmin } from "../components/admin/pages-admin";
import type { AdminPage, AdminPagesOverview } from "../schemas/pages";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push, replace: vi.fn() }),
  usePathname: () => "/admin/pages/privacy",
}));
// The lazy Tiptap editor is covered by its own suite; here a plain field stands in for it.
vi.mock("@/shared/ui/rich-text-editor", () => ({
  RichTextEditor: ({ label, onChange }: { label: string; onChange: (doc: unknown) => void }) => (
    <button
      type="button"
      onClick={() =>
        onChange({
          type: "doc",
          content: [{ type: "paragraph", content: [{ type: "text", text: "Typed" }] }],
        })
      }
    >
      {label}
    </button>
  ),
}));

const doc = (text: string) => ({
  type: "doc" as const,
  content: [{ type: "paragraph" as const, content: [{ type: "text" as const, text }] }],
});

function page(over: Partial<AdminPage> = {}): AdminPage {
  return {
    key: "privacy",
    exists: true,
    title: "Privacy Policy",
    intro: "How this site handles your information.",
    body: doc("Policy"),
    visible: true,
    options: null,
    metaTitle: null,
    metaDescription: null,
    indexed: true,
    contentUpdatedAt: "2026-11-24T00:00:00.000Z",
    version: 2,
    public: true,
    status: "published",
    path: "/privacy",
    ...over,
  };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function wrap(children: ReactNode) {
  return render(
    <TooltipProvider>
      {children}
      <LeaveDialog />
      <Toaster />
    </TooltipProvider>,
  );
}

const saveButton = () => screen.getAllByRole("button", { name: "Save changes" })[0]!;

describe("Pages admin components", () => {
  const originalFetch = globalThis.fetch;
  beforeEach(() => useUnsavedChanges.getState().reset());
  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
    push.mockReset();
  });

  it("[PGS-031] lists the four pages with their status, path, date and edit link", async () => {
    const overview: AdminPagesOverview = {
      pages: [
        page({ key: "about", path: "/about", title: "About" }),
        page(),
        page({ key: "terms", path: "/terms", visible: false, public: false, status: "hidden" }),
        page({ key: "not_found", path: null, contentUpdatedAt: null, exists: false }),
      ],
      footer: {
        wordmark: null,
        copyrightHolder: null,
        licenseLabel: null,
        licenseUrl: null,
        version: 0,
      },
      placeholders: { fullName: "Alex Rivera", siteTitle: "Alex", wordmark: ["Alex", "Rivera"] },
      storageConfigured: true,
      mediaBaseUrl: null,
    };
    const { container } = wrap(<PagesAdmin initial={overview} year={2026} />);
    const rows = screen.getAllByRole("listitem");
    expect(rows.map((r) => within(r).getAllByRole("link")[0]!.textContent)).toEqual([
      "About",
      "Privacy Policy",
      "Terms",
      "Not found page",
    ]);
    expect(within(rows[2]!).getByText("Hidden")).toBeInTheDocument();
    expect(within(rows[2]!).getByText("/terms")).toBeInTheDocument();
    expect(within(rows[3]!).getByText("Shown for broken links")).toBeInTheDocument();
    expect(within(rows[1]!).getByRole("link", { name: "Edit Privacy Policy" })).toHaveAttribute(
      "href",
      "/admin/pages/privacy",
    );
    expect(screen.getByTestId("pages-footer-preview-text")).toHaveTextContent(
      "© 2026 Alex Rivera. · Privacy Policy · Back to top",
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it("[PGS-033] Show on site without text shows the inline error at once", () => {
    wrap(
      <PageEditor
        page={page({ body: null, visible: false, public: false, status: "empty" })}
        storage={{ configured: true, mediaBaseUrl: null }}
      />,
    );
    expect(screen.queryByText("Add the policy text before showing this page.")).toBeNull();
    fireEvent.click(screen.getByRole("switch", { name: "Show on site" }));
    expect(screen.getByText("Add the policy text before showing this page.")).toBeInTheDocument();
    expect(screen.getByText("Last updated · Nov 24, 2026")).toBeInTheDocument();
  });

  it("[PGS-034] a save sends the fields with the version and keeps the editor open", async () => {
    const saved = page({ title: "Privacy", version: 3 });
    const fetchMock = vi.fn(async () => json({ page: saved }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    wrap(<PageEditor page={page()} storage={{ configured: true, mediaBaseUrl: null }} />);
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Privacy" } });
    expect(screen.getAllByText("· 1 field edited")[0]).toBeInTheDocument();
    fireEvent.click(saveButton());
    expect(await screen.findByText("Page saved")).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/admin/pages/privacy");
    expect(JSON.parse(String(init.body))).toMatchObject({ title: "Privacy", version: 2 });
    await waitFor(() => expect(saveButton()).toBeDisabled());
  });

  it("[PGS-034] a 409 keeps the edits and shows the conflict alert with Reload", async () => {
    globalThis.fetch = vi.fn(async () =>
      json({ error: { code: "version_conflict", message: "x" } }, 409),
    ) as unknown as typeof fetch;
    wrap(<PageEditor page={page()} storage={{ configured: true, mediaBaseUrl: null }} />);
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Mine" } });
    fireEvent.click(saveButton());
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("This page changed in another tab. Reload to see the latest.");
    expect(screen.getByLabelText("Title")).toHaveValue("Mine");
    fireEvent.click(within(alert).getByRole("button", { name: "Reload" }));
    expect(await screen.findByText("Leave without saving?")).toBeInTheDocument();
  });

  it("[PGS-035] the dirty field count reaches the leave dialog", () => {
    wrap(<PageEditor page={page()} storage={{ configured: true, mediaBaseUrl: null }} />);
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "A" } });
    fireEvent.click(screen.getByRole("button", { name: "Text" }));
    expect(useUnsavedChanges.getState().forms["pages:privacy"]).toEqual({
      dirtyCount: 2,
      noun: "page",
    });
  });

  it("[PGS-035] edit, save, edit again keeps one Back guard; Discard changes then really goes back", async () => {
    globalThis.fetch = vi.fn(async () =>
      json({ page: page({ title: "Privacy 2", version: 3 }) }),
    ) as unknown as typeof fetch;
    // Earlier tests leave a guard entry behind in this jsdom window: start from a plain entry.
    window.history.replaceState(null, "", "/admin/pages/privacy");
    const push = vi.spyOn(window.history, "pushState");
    wrap(<PageEditor page={page()} storage={{ configured: true, mediaBaseUrl: null }} />);
    fireEvent.change(screen.getByLabelText("Title", { exact: true }), {
      target: { value: "Privacy 2" },
    });
    expect(push).toHaveBeenCalledTimes(1);
    expect(window.history.state?.[BACK_GUARD]).toBe(true);
    fireEvent.click(saveButton());
    expect(await screen.findByText("Page saved")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Intro"), { target: { value: "Edited again" } });
    expect(push).toHaveBeenCalledTimes(1);

    // Browser Back leaves the guard entry: the leave dialog opens on the same page.
    window.history.back();
    expect(await screen.findByText("Leave without saving?")).toBeInTheDocument();
    expect(window.history.state?.[BACK_GUARD]).toBeFalsy();
    const back = vi.spyOn(window.history, "back");
    fireEvent.click(screen.getByRole("button", { name: "Discard changes" }));
    await waitFor(() => expect(back).toHaveBeenCalledTimes(1));
    expect(push).toHaveBeenCalledTimes(1);
  });

  it("[PGS-111] every switch and the editor are described by their captions, helpers and errors", () => {
    wrap(
      <PageEditor
        page={page({
          key: "about",
          options: { showExperience: true, showEducation: true, showStack: true },
        })}
        storage={{ configured: true, mediaBaseUrl: null }}
      />,
    );
    expect(screen.getByRole("switch", { name: "Show on site" })).toHaveAccessibleDescription(
      "Visitors can open this page and find it in the footer.",
    );
    expect(screen.getByRole("switch", { name: "Show in Google" })).toHaveAccessibleDescription(
      "Let search engines list this page.",
    );
    expect(screen.getByRole("switch", { name: "Education" })).toHaveAccessibleDescription(
      "The Education section from your homepage.",
    );
    fireEvent.change(screen.getByLabelText("Intro"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Text" }));
    expect(screen.getByLabelText("Meta title")).toHaveAccessibleDescription(
      "Shown as the blue link in Google. Aim for under 60.",
    );
  });

  it("[PGS-111] a legal page's Show on site is described by its caption, error and last-updated lines", () => {
    wrap(
      <PageEditor
        page={page({ body: null, visible: true, public: false, status: "empty" })}
        storage={{ configured: true, mediaBaseUrl: null }}
      />,
    );
    expect(screen.getByRole("switch", { name: "Show on site" })).toHaveAccessibleDescription(
      "Visitors can open this page and find it in the footer. Add the policy text before showing this page. Last updated · Nov 24, 2026 Changes to the title, intro or text update this date.",
    );
  });

  it("[PGS-036] the Not found editor previews the drawn copy until a field is filled", () => {
    wrap(
      <PageEditor
        page={page({ key: "not_found", title: "", intro: "", body: null, path: null })}
        storage={{ configured: true, mediaBaseUrl: null }}
      />,
    );
    const preview = screen.getByRole("figure", { name: "Preview of the page visitors see" });
    expect(preview).toHaveTextContent("This page wandered off.");
    fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Nothing here." } });
    expect(preview).toHaveTextContent("Nothing here.");
    expect(screen.queryByRole("switch")).toBeNull();
  });
});
