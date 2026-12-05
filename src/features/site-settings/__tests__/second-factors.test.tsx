import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { SecondFactors, type SecurityState } from "../components/second-factors";

const none: SecurityState = {
  totp: { enabled: false },
  passkeys: [],
  backupCodes: { available: false },
  passwordOnly: true,
};
const totpOnly: SecurityState = {
  totp: { enabled: true },
  passkeys: [],
  backupCodes: { available: true },
  passwordOnly: false,
};
const both: SecurityState = {
  totp: { enabled: true },
  passkeys: [
    { id: "pk1", name: "MacBook", createdAt: "2026-11-01T00:00:00.000Z", lastUsedAt: null },
  ],
  backupCodes: { available: true },
  passwordOnly: false,
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("SecondFactors (Account & security)", () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
    cleanup();
  });

  it("[AUTH-057] lists the authenticator, passkeys with dates and backup codes; warns when password-only", async () => {
    const { container, rerender } = render(<SecondFactors initial={both} />);
    const group = screen.getByRole("group", { name: "Two-step verification" });
    expect(group).toHaveTextContent("On · asks for a 6-digit code");
    expect(group).toHaveTextContent("MacBook");
    expect(group).toHaveTextContent("Added Nov 1, 2026 · Last used never");
    expect(within(group).getByRole("button", { name: "Rename MacBook" })).toBeVisible();
    expect(within(group).getByRole("button", { name: "Regenerate" })).toBeVisible();
    expect(container.querySelector('[data-slot="password-only-note"]')).toBeNull();
    expect(await axe(container)).toHaveNoViolations();

    rerender(<SecondFactors key="none" initial={none} />);
    expect(container.querySelector('[data-slot="password-only-note"]')).toHaveTextContent(
      "Sign-in needs only your password.",
    );
    expect(screen.queryByRole("button", { name: "Regenerate" })).toBeNull();
    expect(screen.getByRole("button", { name: "Set up" })).toBeVisible();
  });

  it("[AUTH-058] [AUTH-061] authenticator setup: password, local QR and manual key, code, then backup codes once", async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        json({
          totpURI: "otpauth://totp/Plinth:o%40x.test?secret=ABCDEF&issuer=Plinth",
          manualKey: "ABCDEF",
        }),
      )
      .mockResolvedValueOnce(json({ enabled: true, backupCodes: ["aaaaa-bbbbb", "ccccc-ddddd"] }))
      .mockResolvedValue(json(totpOnly));
    globalThis.fetch = fetchMock as typeof fetch;
    const onFactorChange = vi.fn();
    render(<SecondFactors initial={none} onFactorChange={onFactorChange} />);

    await user.click(screen.getByRole("button", { name: "Set up" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Password"), "correct horse battery");
    await user.click(within(dialog).getByRole("button", { name: "Continue" }));

    expect(await within(dialog).findByRole("img", { name: /QR code/ })).toBeVisible();
    expect(dialog.querySelector('[data-slot="totp-manual-key"]')).toHaveTextContent("ABCDEF");
    // The QR code is drawn locally: no request leaves for an image service.
    expect(fetchMock.mock.calls.map((c) => String(c[0]))).toEqual([
      "/api/admin/security/totp/start",
    ]);
    expect(await axe(dialog)).toHaveNoViolations();

    await user.type(within(dialog).getByLabelText("6-digit code"), "123456");
    await user.click(within(dialog).getByRole("button", { name: "Turn on" }));
    expect(await within(dialog).findByRole("list", { name: "Backup codes" })).toHaveTextContent(
      "aaaaa-bbbbb",
    );
    expect(JSON.parse(String(fetchMock.mock.calls[1]![1]!.body))).toEqual({
      password: "correct horse battery",
      code: "123456",
    });
    expect(onFactorChange).toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "I saved them" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("[AUTH-058] a wrong code is shown on the code field", async () => {
    const user = userEvent.setup();
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(json({ totpURI: "otpauth://totp/x?secret=AB", manualKey: "AB" }))
      .mockResolvedValueOnce(
        json(
          {
            error: {
              code: "validation_failed",
              message: "Validation failed",
              issues: [
                { path: ["code"], message: "That code isn't valid. Check the app and try again." },
              ],
            },
          },
          400,
        ),
      ) as typeof fetch;
    render(<SecondFactors initial={none} />);
    await user.click(screen.getByRole("button", { name: "Set up" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Password"), "pw-pw-pw-pw-pw");
    await user.click(within(dialog).getByRole("button", { name: "Continue" }));
    await user.type(await within(dialog).findByLabelText("6-digit code"), "000000");
    await user.click(within(dialog).getByRole("button", { name: "Turn on" }));
    expect(
      await within(dialog).findByText("That code isn't valid. Check the app and try again."),
    ).toBeVisible();
  });

  it("[AUTH-059] [AUTH-061] removing the last factor warns about password-only and needs the password", async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({ removed: true, passwordOnly: true }))
      .mockResolvedValue(json(none));
    globalThis.fetch = fetchMock as typeof fetch;
    render(<SecondFactors initial={totpOnly} />);
    await user.click(screen.getByRole("button", { name: "Remove" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("alert")).toHaveTextContent(
      "Sign-in will need only your password.",
    );
    const confirm = within(dialog).getByRole("button", { name: "Remove and use password only" });
    expect(await axe(dialog)).toHaveNoViolations();
    await user.click(confirm);
    expect(await within(dialog).findByText("Enter your password")).toBeVisible();
    expect(fetchMock).not.toHaveBeenCalled();
    await user.type(within(dialog).getByLabelText("Password"), "pw-pw-pw-pw-pw");
    await user.click(confirm);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0]![0]).toBe("/api/admin/security/totp");
    expect(fetchMock.mock.calls[0]![1]!.method).toBe("DELETE");
  });

  it("[AUTH-059] removing one of two factors has no password-only warning", async () => {
    const user = userEvent.setup();
    render(<SecondFactors initial={both} />);
    await user.click(screen.getByRole("button", { name: "Remove MacBook" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByRole("alert")).toBeNull();
    expect(within(dialog).getByRole("button", { name: "Remove" })).toBeVisible();
  });
});
