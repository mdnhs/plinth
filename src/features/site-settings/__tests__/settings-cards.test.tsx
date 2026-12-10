import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { AdminProviders } from "@/features/admin-shell";
import { useUnsavedChanges } from "@/features/admin-shell/client";
import { SettingsFrame } from "../components/settings-frame";
import { defaultSiteSettings, type SiteSettings } from "../index";

function makeSettings(overrides?: Partial<SiteSettings>): SiteSettings {
  const base = defaultSiteSettings();
  return {
    ...base,
    title: "Alex Rivera",
    description: "Staff frontend engineer portfolio.",
    contactEmail: "alex@example.com",
    storage: {
      accountId: null,
      bucket: null,
      accessKeyId: null,
      publicBaseUrl: null,
    },
    storageCheck: { ok: null, reason: null },
    seo: {
      ...base.seo,
      metaTitle: "Alex Rivera",
    },
    version: 1,
    updatedAt: new Date("2026-11-27T00:00:00.000Z"),
    ...overrides,
  };
}

const baseProps = {
  siteDomain: "alexrivera.dev",
  secretConfigured: false,
  corsRuleJson: JSON.stringify([{ AllowedOrigins: ["https://alexrivera.dev"] }], null, 2),
  account: {
    email: "owner@example.com",
    passwordUpdatedAt: "2026-11-20T00:00:00.000Z",
  },
  secondFactors: {
    totp: { enabled: true },
    passkeys: [],
    backupCodes: { available: true },
    passwordOnly: false,
  },
  initialSessions: [
    {
      id: "sess-current",
      current: true,
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X) Chrome/130.0.0.0",
      ipAddress: "127.0.0.1",
      createdAt: "2026-11-27T00:00:00.000Z",
      updatedAt: "2026-11-27T00:00:00.000Z",
      expiresAt: "2026-12-27T00:00:00.000Z",
    },
    {
      id: "sess-mobile",
      current: false,
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Safari/605.1",
      ipAddress: "10.0.0.12",
      createdAt: "2026-11-26T00:00:00.000Z",
      updatedAt: "2026-11-26T12:00:00.000Z",
      expiresAt: "2026-12-26T00:00:00.000Z",
    },
  ],
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("SettingsFrame and cards", () => {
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

  it("[SET-020] [SET-021] [SET-022] [AUTH-035] [AUTH-040] [AUTH-057] renders sub-nav sections, read-only domain, second factors (AUTH-057), and passes axe", async () => {
    const { container } = render(
      <AdminProviders>
        <SettingsFrame initialSettings={makeSettings()} {...baseProps} />
      </AdminProviders>,
    );

    expect(screen.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
    expect(screen.getByRole("link", { name: "General" })).toHaveAttribute("href", "#general");
    expect(screen.getByRole("link", { name: "SEO & sharing" })).toHaveAttribute("href", "#seo");
    expect(screen.getByRole("link", { name: "Account & security" })).toHaveAttribute(
      "href",
      "#account",
    );
    expect(screen.getByRole("link", { name: "Storage" })).toHaveAttribute("href", "#storage");

    expect(screen.getAllByText("alexrivera.dev").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/HTTPS active/i)).toBeVisible();
    expect(screen.getByText("Not configured")).toBeVisible();

    const factors = screen.getByRole("group", { name: "Two-step verification" });
    expect(factors).toHaveTextContent("Authenticator app");
    expect(factors).toHaveTextContent("On · asks for a 6-digit code");

    expect(screen.getByText("This device")).toBeVisible();
    expect(screen.getByText("iPhone · Safari")).toBeVisible();

    expect(await axe(container)).toHaveNoViolations();
  });

  it("[SET-030] the Contact email helper reads 'Shown in Let’s Talk.' (OD-216)", () => {
    render(
      <AdminProviders>
        <SettingsFrame initialSettings={makeSettings()} {...baseProps} />
      </AdminProviders>,
    );
    expect(screen.getByLabelText("Contact email")).toHaveAccessibleDescription(
      "Shown in Let’s Talk.",
    );
  });

  it("[MSG-062] with the contact slot the sub-nav lists Contact form (#contact) between SEO & sharing and Account & security", () => {
    render(
      <AdminProviders>
        <SettingsFrame
          initialSettings={makeSettings()}
          {...baseProps}
          contact={<section id="contact">Contact cards</section>}
        />
      </AdminProviders>,
    );
    const nav = screen.getByRole("navigation", { name: "Settings sections" });
    const links = Array.from(nav.querySelectorAll("a")).map((a) => [
      a.textContent,
      a.getAttribute("href"),
    ]);
    expect(links).toEqual([
      ["General", "#general"],
      ["Appearance", "#appearance"],
      ["SEO & sharing", "#seo"],
      ["Contact form", "#contact"],
      ["Account & security", "#account"],
      ["Storage", "#storage"],
    ]);
    expect(screen.getByText("Contact cards")).toBeInTheDocument();
  });

  it("[GHB-040] with the github slot the sub-nav lists GitHub (#github) after Storage and the card renders last", () => {
    render(
      <AdminProviders>
        <SettingsFrame
          initialSettings={makeSettings()}
          {...baseProps}
          contact={<section id="contact">Contact cards</section>}
          github={<section id="github">GitHub card</section>}
        />
      </AdminProviders>,
    );
    const nav = screen.getByRole("navigation", { name: "Settings sections" });
    const links = Array.from(nav.querySelectorAll("a")).map((a) => [
      a.textContent,
      a.getAttribute("href"),
    ]);
    expect(links).toEqual([
      ["General", "#general"],
      ["Appearance", "#appearance"],
      ["SEO & sharing", "#seo"],
      ["Contact form", "#contact"],
      ["Account & security", "#account"],
      ["Storage", "#storage"],
      ["GitHub", "#github"],
    ]);
    const github = screen.getByText("GitHub card");
    const storage = document.getElementById("storage")!;
    expect(storage.compareDocumentPosition(github) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("[SET-023] [SET-024] [SET-030] [SET-031] [SET-032] [SET-035] [SET-036] [SET-038] [SET-049] saves General, increments shared version for SEO save, and updates unsaved guard", async () => {
    const initial = makeSettings();
    const afterGeneral: SiteSettings = {
      ...initial,
      title: "Alex Rivera Studio",
      contactEmail: "studio@alexrivera.dev",
      version: 2,
    };
    const afterSeo: SiteSettings = {
      ...afterGeneral,
      description:
        "Staff product engineer building reliable design systems and modern web tooling.",
      seo: {
        ...afterGeneral.seo,
        metaTitle: "Alex Rivera — Systems",
      },
      version: 3,
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(afterGeneral))
      .mockResolvedValueOnce(jsonResponse(afterSeo));
    globalThis.fetch = fetchMock as typeof fetch;

    render(
      <AdminProviders>
        <SettingsFrame initialSettings={initial} {...baseProps} />
      </AdminProviders>,
    );

    const titleInput = screen.getByLabelText("Site title");
    fireEvent.change(titleInput, { target: { value: "Alex Rivera Studio" } });
    const emailInput = screen.getByLabelText("Contact email");
    fireEvent.change(emailInput, { target: { value: "bad-email" } });
    fireEvent.blur(emailInput);
    expect(useUnsavedChanges.getState().forms["settings:general"]?.dirtyCount).toBe(1);

    expect(screen.getByText("Enter a valid email address.")).toBeVisible();
    expect(screen.getByRole("button", { name: "Save general" })).toBeDisabled();
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Contact email"), {
      target: { value: "studio@alexrivera.dev" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save general" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      version: 1,
      title: "Alex Rivera Studio",
      contactEmail: "studio@alexrivera.dev",
    });
    expect(useUnsavedChanges.getState().forms["settings:general"]?.dirtyCount).toBe(0);

    fireEvent.change(screen.getByLabelText("Meta title"), {
      target: { value: "Alex Rivera — Systems" },
    });
    fireEvent.change(screen.getByLabelText("Meta description"), {
      target: {
        value: "Staff product engineer building reliable design systems and modern web tooling.",
      },
    });
    expect(useUnsavedChanges.getState().forms["settings:seo"]?.dirtyCount).toBe(1);

    fireEvent.click(screen.getByRole("button", { name: "Save SEO" }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
    expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body))).toEqual({
      version: 2,
      description:
        "Staff product engineer building reliable design systems and modern web tooling.",
      seo: {
        metaTitle: "Alex Rivera — Systems",
        ogImageKey: null,
      },
    });
    expect(useUnsavedChanges.getState().forms["settings:seo"]?.dirtyCount).toBe(0);
  });

  it("[SET-040] [SET-041] [SET-042] [SET-043] [SET-044] [SET-045] [SET-046] saves Storage + write-only secret, tests connection, clears secret, and copies CORS rule", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    const initial = makeSettings();
    const afterStorage: SiteSettings = {
      ...initial,
      storage: {
        accountId: "a".repeat(32),
        bucket: "plinth-media",
        accessKeyId: "AKIA1234567890ABCDEF",
        publicBaseUrl: "https://media.alexrivera.dev",
      },
      storageCheck: { ok: null, reason: null },
      version: 2,
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(afterStorage))
      .mockResolvedValueOnce(jsonResponse({ key: "storage.r2.secretAccessKey", configured: true }))
      .mockResolvedValueOnce(jsonResponse({ ok: true }))
      .mockResolvedValueOnce(
        jsonResponse({ key: "storage.r2.secretAccessKey", configured: false }),
      );
    globalThis.fetch = fetchMock as typeof fetch;

    render(
      <AdminProviders>
        <SettingsFrame initialSettings={initial} {...baseProps} />
      </AdminProviders>,
    );

    fireEvent.change(screen.getByLabelText("Account ID"), {
      target: { value: "a".repeat(32) },
    });
    fireEvent.change(screen.getByLabelText("Bucket"), {
      target: { value: "plinth-media" },
    });
    fireEvent.change(screen.getByLabelText("Access key ID"), {
      target: { value: "AKIA1234567890ABCDEF" },
    });
    fireEvent.change(screen.getByLabelText("Secret access key"), {
      target: { value: "super-secret-value-123" },
    });
    fireEvent.change(screen.getByLabelText("Public base URL"), {
      target: { value: "https://media.alexrivera.dev" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Save storage" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
    expect(fetchMock.mock.calls[1]?.[0]).toBe(
      "/api/admin/settings/secrets/storage.r2.secretAccessKey",
    );
    expect(fetchMock.mock.calls[1]?.[1]?.method).toBe("PUT");

    expect(await screen.findByText("Untested")).toBeVisible();
    const secretField = screen.getByLabelText("Secret access key") as HTMLInputElement;
    expect(secretField.value).toBe("");
    expect(secretField.placeholder).toContain("••••");
    expect(document.body.innerHTML).not.toContain("super-secret-value-123");

    fireEvent.click(screen.getByRole("button", { name: "Show CORS rule" }));
    fireEvent.click(screen.getByRole("button", { name: "Copy CORS rule" }));
    expect(writeText).toHaveBeenCalledWith(baseProps.corsRuleJson);

    fireEvent.click(screen.getByRole("button", { name: "Test connection" }));
    expect(await screen.findByText("Connected")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Clear secret" }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(4);
    });
    expect(fetchMock.mock.calls[3]?.[1]?.method).toBe("DELETE");
    expect(await screen.findByText("Not configured")).toBeVisible();
  });

  it("[SET-037] Replace image handles 409 storage_not_configured and presigned R2 PUT upload", async () => {
    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL: vi.fn(() => "blob:mock-og"),
    });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(
          { error: { code: "storage_not_configured", message: "Configure R2 first" } },
          409,
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          key: "uploads/2026/og-cover.png",
          url: "https://bucket.r2.cloudflarestorage.com/presigned",
          headers: { "content-type": "image/png" },
        }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 200 }));
    globalThis.fetch = fetchMock as typeof fetch;

    const { container } = render(
      <AdminProviders>
        <SettingsFrame initialSettings={makeSettings()} {...baseProps} />
      </AdminProviders>,
    );

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const png = new File([new Uint8Array([1, 2, 3])], "og.png", { type: "image/png" });

    fireEvent.change(fileInput, { target: { files: [png] } });
    expect(await screen.findByText("Storage is not configured")).toBeVisible();

    fireEvent.change(fileInput, { target: { files: [png] } });
    expect(await screen.findByText("Image uploaded")).toBeVisible();
    expect(useUnsavedChanges.getState().forms["settings:seo"]?.dirtyCount).toBe(1);
    vi.unstubAllGlobals();
  });

  it("[AUTH-036] [AUTH-037] [AUTH-041] [AUTH-042] validates password change modal, maps server error, and revokes non-current session", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(
          {
            error: {
              code: "validation_failed",
              message: "Validation failed",
              issues: [{ path: ["currentPassword"], message: "Current password is incorrect" }],
            },
          },
          400,
        ),
      )
      .mockResolvedValueOnce(jsonResponse({ revoked: true }));
    globalThis.fetch = fetchMock as typeof fetch;

    render(
      <AdminProviders>
        <SettingsFrame initialSettings={makeSettings()} {...baseProps} />
      </AdminProviders>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Change password" }));
    expect(screen.getByRole("dialog")).toBeVisible();

    fireEvent.change(screen.getByLabelText("Current password"), {
      target: { value: "wrong-pass" },
    });
    fireEvent.change(screen.getByLabelText("New password"), {
      target: { value: "brand-new-passphrase-99" },
    });
    fireEvent.change(screen.getByLabelText("Confirm new password"), {
      target: { value: "mismatch-pass" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Update password" }));
    expect(await screen.findByText("Passwords do not match.")).toBeVisible();

    fireEvent.change(screen.getByLabelText("Confirm new password"), {
      target: { value: "brand-new-passphrase-99" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Update password" }));
    expect(await screen.findByText("Current password is incorrect")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

    await waitFor(() => {
      expect(screen.queryByText("iPhone · Safari")).not.toBeInTheDocument();
    });
    expect(screen.getByText("This device")).toBeVisible();
  });
});
