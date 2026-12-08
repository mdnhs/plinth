import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AdminProviders } from "@/features/admin-shell";
import { defaultSiteSettings } from "@/features/site-settings";
import { SeoDashboard } from "../components/seo-dashboard";
import type { SeoDashboardData, SeoPageRow } from "../server/seo-check";

const about: SeoPageRow = {
  path: "/about",
  label: "About",
  metaTitle: "a".repeat(41),
  metaDescription: "d".repeat(138),
  status: "good",
  indexed: true,
  editHref: "/admin/pages/about",
  indexedSwitch: { href: "/api/admin/pages/about/indexed", version: 4 },
};

function data(pages: SeoPageRow[]): SeoDashboardData {
  const base = defaultSiteSettings();
  return {
    settings: {
      ...base,
      title: "Alex Rivera",
      seo: { ...base.seo, indexingEnabled: true },
      version: 1,
      updatedAt: new Date("2026-11-27T00:00:00.000Z"),
    },
    score: 100,
    passedCount: 1,
    totalChecks: 1,
    issues: [],
    checkedAt: null,
    pages: [
      {
        path: "/",
        label: "Home",
        metaTitle: "Alex Rivera",
        metaDescription: "Home",
        status: "good",
        indexed: true,
      },
      ...pages,
    ],
  };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function renderDashboard(initial: SeoDashboardData) {
  render(
    <AdminProviders>
      <SeoDashboard
        initialData={initial}
        siteUrl="https://alexrivera.dev"
        siteDomain="alexrivera.dev"
      />
    </AdminProviders>,
  );
  return screen.getByRole("row", { name: /About/ });
}

describe("SEO Pages card rows of the pages", () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    cleanup();
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("[PGS-101] a page row shows its meters, status and edit link", () => {
    const row = renderDashboard(data([about]));
    expect(within(row).getByText("alexrivera.dev/about")).toBeInTheDocument();
    expect(within(row).getByText("41 / 60")).toBeInTheDocument();
    expect(within(row).getByText("138 / 160")).toBeInTheDocument();
    expect(within(row).getByText("Good")).toBeInTheDocument();
    expect(within(row).getByRole("link", { name: "Edit About" })).toHaveAttribute(
      "href",
      "/admin/pages/about",
    );
    const home = screen.getByRole("row", { name: /Home/ });
    expect(within(home).queryByRole("link")).toBeNull();
  });

  it("[PGS-101] the In Google switch saves the page at once and refreshes the card", async () => {
    const fresh = data([{ ...about, indexed: false, status: "hidden" }]);
    const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async (url) => {
      if (url === "/api/admin/pages/about/indexed") return json({ page: {} });
      if (url === "/api/admin/seo") return json(fresh);
      return json({}, 404);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const row = renderDashboard(data([about]));
    const toggle = within(row).getByRole("switch", { name: "Show About in Google" });
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-checked", "false");
    await waitFor(() => expect(within(row).getByText("Hidden from Google")).toBeInTheDocument());
    const put = fetchMock.mock.calls.find(([u]) => u === "/api/admin/pages/about/indexed")!;
    expect(put[1]?.method).toBe("PUT");
    expect(JSON.parse(String(put[1]?.body))).toEqual({ indexed: false, version: 4 });
    // No site-wide confirm for a page row.
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("[PGS-101] a failed save puts the switch back and says so", async () => {
    globalThis.fetch = vi.fn(async () =>
      json({ error: { code: "x", message: "boom" } }, 500),
    ) as unknown as typeof fetch;
    const row = renderDashboard(data([about]));
    const toggle = within(row).getByRole("switch", { name: "Show About in Google" });
    fireEvent.click(toggle);
    await waitFor(() => expect(toggle).toHaveAttribute("aria-checked", "true"));
    expect(await screen.findByText(/Couldn't/)).toBeInTheDocument();
  });

  it("[PGS-101] a 409 reloads the card with the latest page", async () => {
    const fresh = data([
      { ...about, metaTitle: "Newer", indexedSwitch: { ...about.indexedSwitch!, version: 5 } },
    ]);
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/api/admin/pages/about/indexed")
        return json({ error: { code: "version_conflict", message: "changed" } }, 409);
      if (url === "/api/admin/seo") return json(fresh);
      return json({}, 404);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const row = renderDashboard(data([about]));
    fireEvent.click(within(row).getByRole("switch", { name: "Show About in Google" }));
    await waitFor(() =>
      expect(screen.getByRole("row", { name: /About/ })).toHaveTextContent("5 / 60"),
    );
    expect(
      within(screen.getByRole("row", { name: /About/ })).getByRole("switch", {
        name: "Show About in Google",
      }),
    ).toHaveAttribute("aria-checked", "true");
  });

  it("[PGS-101] a save whose card refresh fails keeps the saved value", async () => {
    globalThis.fetch = vi.fn(async (url: string) => {
      if (url === "/api/admin/pages/about/indexed") return json({ page: { version: 5 } });
      return json({ error: { code: "internal", message: "x" } }, 500);
    }) as unknown as typeof fetch;
    const row = renderDashboard(data([about]));
    const toggle = within(row).getByRole("switch", { name: "Show About in Google" });
    fireEvent.click(toggle);
    expect(await screen.findByText("About hidden from Google")).toBeInTheDocument();
    expect(toggle).toHaveAttribute("aria-checked", "false");
  });
});
