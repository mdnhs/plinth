import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { AdminProviders } from "@/features/admin-shell";
import { useUnsavedChanges } from "@/features/admin-shell/client";
import { defaultSiteSettings, type SiteSettings } from "@/features/site-settings";
import { SeoDashboard } from "../components/seo-dashboard";
import type { SeoDashboardData } from "../server/seo-check";

function makeSeoData(overrides?: Partial<SeoDashboardData>): SeoDashboardData {
  const base = defaultSiteSettings();
  const settings: SiteSettings = {
    ...base,
    title: "Alex Rivera",
    description: "",
    seo: {
      ...base.seo,
      metaTitle: "Alex Rivera",
      titleTemplate: "%s · Alex Rivera",
      indexingEnabled: true,
    },
    version: 1,
    updatedAt: new Date("2026-11-27T00:00:00.000Z"),
  };
  return {
    settings,
    score: 80,
    passedCount: 4,
    totalChecks: 5,
    issues: [
      {
        id: "meta-description",
        severity: "error",
        title: "Homepage meta description is empty",
        detail: "Add 120 to 160 characters so Google shows a tailored summary.",
        fixHref: "/admin/seo#defaults",
        fixLabel: "Write description",
      },
    ],
    checkedAt: null,
    pages: [
      {
        path: "/",
        label: "Home",
        metaTitle: "Alex Rivera",
        metaDescription: "",
        status: "no_description",
        indexed: true,
      },
    ],
    ...overrides,
  };
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("SeoDashboard", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    useUnsavedChanges.getState().reset();
  });

  afterEach(() => {
    cleanup();
    useUnsavedChanges.getState().reset();
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("[SEO-020] [SEO-021] [SEO-022] [SEO-026] [SEO-027] renders score, honest GSC placeholders, issues list, Google preview Desktop/Mobile switch, and passes axe", async () => {
    const { container } = render(
      <AdminProviders>
        <SeoDashboard
          initialData={makeSeoData()}
          siteUrl="https://alexrivera.dev"
          siteDomain="alexrivera.dev"
        />
      </AdminProviders>,
    );

    expect(screen.getByRole("heading", { name: "SEO", level: 1 })).toBeVisible();
    expect(screen.getByText("80 / 100")).toBeVisible();
    expect(screen.getAllByText("—").length).toBeGreaterThanOrEqual(3);
    expect(screen.getByText("Homepage meta description is empty")).toBeVisible();
    expect(screen.getByRole("link", { name: "Write description" })).toHaveAttribute(
      "href",
      "/admin/seo#defaults",
    );

    const preview = container.querySelector('[data-slot="google-snippet-preview"]');
    expect(preview).toHaveAttribute("data-mode", "desktop");

    fireEvent.click(screen.getByRole("radio", { name: "Mobile" }));
    expect(preview).toHaveAttribute("data-mode", "mobile");

    expect(await axe(container)).toHaveNoViolations();
  });

  it("[SEO-024] [SEO-025] [SEO-028] [SEO-029] [SEO-030] [SEO-031] runs SEO check, validates & saves Defaults, filters Pages, and confirms before disabling indexing", async () => {
    const initial = makeSeoData();
    const afterCheck: SeoDashboardData = {
      ...initial,
      score: 100,
      passedCount: 5,
      totalChecks: 5,
      issues: [],
      checkedAt: "2026-11-27T12:00:00.000Z",
    };
    const afterDefaults: SiteSettings = {
      ...initial.settings,
      description:
        "Staff product engineer building reliable design systems, developer tools, and fast interfaces.",
      seo: {
        ...initial.settings.seo,
        titleTemplate: "%s — Alex Rivera",
      },
      version: 2,
    };
    const afterNoIndex: SiteSettings = {
      ...afterDefaults,
      seo: {
        ...afterDefaults.seo,
        indexingEnabled: false,
      },
      version: 3,
    };

    let liveData = afterCheck;
    const fetchMock = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      if (url === "/api/admin/seo/check" && init?.method === "POST") {
        return jsonResponse(afterCheck);
      }
      if (url === "/api/admin/settings" && init?.method === "PATCH") {
        const body = JSON.parse(String(init.body));
        const nextSettings = body.version === 1 ? afterDefaults : afterNoIndex;
        liveData = { ...liveData, settings: nextSettings };
        return jsonResponse(nextSettings);
      }
      if (url === "/api/admin/seo") {
        return jsonResponse(liveData);
      }
      return jsonResponse({}, 404);
    });
    globalThis.fetch = fetchMock as typeof fetch;

    render(
      <AdminProviders>
        <SeoDashboard
          initialData={initial}
          siteUrl="https://alexrivera.dev"
          siteDomain="alexrivera.dev"
        />
      </AdminProviders>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Run SEO check" }));
    expect(await screen.findByText("100 / 100")).toBeVisible();
    expect(screen.getByText("Every automated SEO check passed.")).toBeVisible();

    fireEvent.click(screen.getByRole("tab", { name: /Hidden/i }));
    expect(screen.getByText("No pages match this filter.")).toBeVisible();
    fireEvent.click(screen.getByRole("tab", { name: /All/i }));
    expect(screen.getByText("Home")).toBeVisible();

    fireEvent.change(screen.getByLabelText("Title template"), {
      target: { value: "Missing placeholder" },
    });
    expect(useUnsavedChanges.getState().forms["seo:defaults"]?.dirtyCount).toBe(1);
    const saveDefaultsBtn = screen.getByRole("button", { name: "Save defaults" });
    expect(saveDefaultsBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText("Title template"), {
      target: { value: "%s — Alex Rivera" },
    });
    fireEvent.change(screen.getByLabelText("Default description"), {
      target: {
        value:
          "Staff product engineer building reliable design systems, developer tools, and fast interfaces.",
      },
    });
    fireEvent.click(saveDefaultsBtn);

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([u, i]) => u === "/api/admin/settings" && i?.method === "PATCH"),
      ).toBe(true);
    });
    const firstPatch = fetchMock.mock.calls.find(
      ([u, i]) => u === "/api/admin/settings" && i?.method === "PATCH",
    );
    expect(JSON.parse(String(firstPatch?.[1]?.body))).toEqual({
      version: 1,
      description:
        "Staff product engineer building reliable design systems, developer tools, and fast interfaces.",
      seo: {
        titleTemplate: "%s — Alex Rivera",
        ogImageKey: null,
      },
    });
    await waitFor(() => {
      expect(useUnsavedChanges.getState().forms["seo:defaults"]?.dirtyCount).toBe(0);
    });

    const patchCountBeforeConfirm = fetchMock.mock.calls.filter(
      ([u, i]) => u === "/api/admin/settings" && i?.method === "PATCH",
    ).length;
    fireEvent.click(screen.getByRole("switch", { name: "Let search engines index the site" }));
    expect(await screen.findByRole("dialog")).toBeVisible();
    expect(
      fetchMock.mock.calls.filter(([u, i]) => u === "/api/admin/settings" && i?.method === "PATCH")
        .length,
    ).toBe(patchCountBeforeConfirm);

    fireEvent.click(screen.getByRole("button", { name: "Disable indexing" }));
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.filter(([u, i]) => u === "/api/admin/settings" && i?.method === "PATCH")
          .length,
      ).toBe(patchCountBeforeConfirm + 1);
    });
    const secondPatch = fetchMock.mock.calls
      .filter(([u, i]) => u === "/api/admin/settings" && i?.method === "PATCH")
      .at(1);
    expect(JSON.parse(String(secondPatch?.[1]?.body))).toEqual({
      version: 2,
      seo: { indexingEnabled: false },
    });
  });
});
