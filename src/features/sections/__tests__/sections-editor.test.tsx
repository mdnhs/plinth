import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { AdminProviders } from "@/features/admin-shell";
import { HOMEPAGE_LAYOUT_DEFAULTS } from "@/server/db/seed";
import { MobileSiteSections } from "../components/mobile-site-sections";
import { SectionsEditor } from "../components/sections-editor";

const initialLayout = {
  sections: HOMEPAGE_LAYOUT_DEFAULTS.map((item) => ({ ...item })),
  version: 1,
  updatedAt: new Date("2026-11-27T00:00:00.000Z"),
};

describe("SectionsEditor and MobileSiteSections", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    vi.useRealTimers();
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("[SEC-002] [SEC-010] [SEC-011] [SEC-012] [SEC-013] [SEC-014] [SEC-015] [SEC-046] renders Hero locked first, dynamic summaries, live preview, and passes axe", async () => {
    const { container } = render(
      <AdminProviders>
        <SectionsEditor
          initialLayout={initialLayout}
          initialSummaries={{
            experience: { text: "3 roles · 1 current" },
            stack: { text: "14 tools · 3 missing logos", tone: "error" },
          }}
        />
      </AdminProviders>,
    );

    expect(screen.getByRole("heading", { name: "Sections & layout", level: 1 })).toBeVisible();
    expect(screen.getByText("Always shown")).toBeVisible();
    expect(screen.getByText("3 roles · 1 current")).toBeVisible();
    expect(screen.getByText("14 tools · 3 missing logos")).toHaveClass("truncate");
    expect(screen.getByRole("switch", { name: "Show Experience on the homepage" })).toBeChecked();
    expect(screen.getByRole("button", { name: "Reorder Experience" })).toBeVisible();
    expect(
      screen.getByText(/Hidden sections are also removed from the footer menu/i),
    ).toBeVisible();

    expect(await axe(container)).toHaveNoViolations();
  });

  it("[SEC-020] [SEC-023] [SEC-025] coalesces rapid toggles within 500ms and hides toggled section from live preview", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn().mockImplementation(async (_url, init?: RequestInit) => {
      const parsed = JSON.parse(String(init?.body));
      return new Response(
        JSON.stringify({
          sections: parsed.sections,
          version: 2,
          updatedAt: new Date().toISOString(),
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });
    globalThis.fetch = fetchMock as typeof fetch;

    render(
      <AdminProviders>
        <SectionsEditor initialLayout={initialLayout} />
      </AdminProviders>,
    );

    fireEvent.click(screen.getByRole("switch", { name: "Show GitHub contributions on the homepage" }));
    fireEvent.click(screen.getByRole("switch", { name: "Show Blog on the homepage" }));

    expect(fetchMock).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(body.version).toBe(1);
    expect(body.sections.find((s: { type: string }) => s.type === "github").visible).toBe(false);
    expect(body.sections.find((s: { type: string }) => s.type === "blog").visible).toBe(false);

    const preview = screen.getByLabelText("Live homepage preview");
    expect(preview).not.toHaveTextContent("GitHub");
    expect(preview).not.toHaveTextContent("Blog");
  });

  it("[SEC-022] [SEC-024] keyboard Space + Arrow + Esc cancels without saving; 500 error reverts and offers Retry", async () => {
    vi.useFakeTimers();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { code: "internal", message: "boom" } }), {
          status: 500,
          headers: { "content-type": "application/json" },
        }),
      )
      .mockImplementationOnce(async (_url, init?: RequestInit) => {
        const parsed = JSON.parse(String(init?.body));
        return new Response(
          JSON.stringify({
            sections: parsed.sections,
            version: 2,
            updatedAt: new Date().toISOString(),
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      });
    globalThis.fetch = fetchMock as typeof fetch;

    render(
      <AdminProviders>
        <SectionsEditor initialLayout={initialLayout} />
      </AdminProviders>,
    );

    const handle = screen.getByRole("button", { name: "Reorder Experience" });
    fireEvent.keyDown(handle, { key: " " });
    fireEvent.keyDown(handle, { key: "ArrowDown" });
    expect(screen.getByText(/Moving “Experience”/)).toBeInTheDocument();
    expect(screen.getByText("Moving")).toBeInTheDocument();
    // Figma 91:1178 moving state: the row's place shows the drop slot and the row is lifted above it; the same
    // handle element stays mounted (focus is kept).
    const movingRow = document.querySelector('[data-slot="section-row"][data-moving="true"]')!;
    expect(movingRow.querySelector('[data-slot="section-drop-slot"]')).toHaveTextContent(
      /^Drop here · Experience moves to position 3$/,
    );
    expect(movingRow.querySelector('[data-slot="section-row-lifted"]')).toContainElement(handle);
    expect(handle.isConnected).toBe(true);

    // Esc cancels and restores original order without saving.
    fireEvent.keyDown(handle, { key: "Escape" });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
    });
    expect(fetchMock).not.toHaveBeenCalled();

    // Commit reorder via keyboard, trigger 500 -> reverts + Retry succeeds.
    fireEvent.keyDown(handle, { key: " " });
    fireEvent.keyDown(handle, { key: "ArrowDown" });
    fireEvent.keyDown(handle, { key: " " });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });

    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't save changes");
    const retryBtn = screen.getByRole("button", { name: "Retry" });
    expect(screen.getByRole("switch", { name: "Show Experience on the homepage" })).toBeChecked();

    await act(async () => {
      fireEvent.click(retryBtn);
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("[SEC-030] [SEC-031] [SEC-032] MobileSiteSections matches desktop layout store, keeps 44px targets, and passes axe", async () => {
    const { container } = render(
      <AdminProviders>
        <MobileSiteSections initialLayout={initialLayout} />
      </AdminProviders>,
    );
    expect(screen.getByText("Saved automatically")).toBeVisible();
    expect(screen.getByText("Always shown")).toBeVisible();
    expect(screen.getByRole("button", { name: "Reorder Blog" })).toHaveClass("size-11");
    expect(await axe(container)).toHaveNoViolations();
  });

  it("[SEC-030] the mobile Site rows follow 109:5374: padding 10/14/10/10, Caption label, 20px icons, 44x44 handle", () => {
    render(
      <AdminProviders>
        <MobileSiteSections initialLayout={initialLayout} />
      </AdminProviders>,
    );
    const rows = document.querySelectorAll('[data-slot="mobile-section-row"]');
    expect(rows.length).toBeGreaterThan(1);
    for (const row of rows) {
      const classes = row.className.split(/\s+/);
      for (const c of ["py-[10px]", "pr-[14px]", "pl-[10px]", "h-[52px]"])
        expect(classes).toContain(c);
    }
    const row = document.querySelector('[data-section="testimonials"]')!;
    const label = row.querySelector('[data-slot="mobile-section-label"]')!;
    expect(label.className.split(/\s+/)).toContain("text-caption");
    expect(label).toHaveTextContent("Testimonials");
    const icons = row.querySelectorAll(
      '[data-slot="mobile-section-handle"] svg, [data-slot="mobile-section-icon"] svg',
    );
    expect(icons).toHaveLength(2);
    for (const svg of icons) {
      expect(svg.getAttribute("width")).toBe("20");
      expect(svg.getAttribute("height")).toBe("20");
    }
    expect(row.querySelector('[data-slot="mobile-section-icon"]')!.className).toContain("size-5");
    const handle = row.querySelector('[data-slot="mobile-section-handle"]')!;
    for (const c of ["size-11", "-ml-[10px]", "pl-[10px]"])
      expect(handle.className.split(/\s+/)).toContain(c);
  });
});

