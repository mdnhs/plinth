import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { SignInForm } from "../components/sign-in-form";
import { TwoFactorForm } from "../components/two-factor-form";

const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
}));

describe("Admin sign-in and 2-step UI", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    pushMock.mockReset();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("[AUTH-020] SignInForm shows the Figma footnote under the card", () => {
    const { container } = render(
      <SignInForm ownerName="Owner" siteDomain="example.test" nextPath="/admin" />,
    );
    const footnote = container.querySelector('[data-slot="auth-footnote"]');
    expect(footnote).toHaveTextContent(
      "Only the site owner can sign in. Visitors use the Let’s Talk form.",
    );
    // Outside the card, after it (Figma 101:4763 sits 24px below the card).
    expect(container.querySelector('[data-slot="auth-card"]')!.contains(footnote)).toBe(false);
  });

  it("[AUTH-020] SignInForm validates fields, toggles Forgot password help, and is axe clean", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <SignInForm
        ownerName="Alex Rivera"
        siteDomain="alexrivera.dev"
        nextPath="/admin/sections"
        expired
      />,
    );

    expect(screen.getByRole("status")).toHaveTextContent(/session expired/i);
    await user.click(screen.getByRole("button", { name: /Sign in/i }));
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Password")).toHaveAttribute("aria-invalid", "true");

    await user.click(screen.getByRole("button", { name: "Forgot password?" }));
    expect(screen.getByText(/pnpm owner:reset/)).toBeInTheDocument();

    expect(await axe(container)).toHaveNoViolations();
  });

  it("[AUTH-021] SignInForm posts email, password and rememberMe and preserves nextPath on 2FA redirect", async () => {
    const user = userEvent.setup();
    const assignMock = vi.fn();
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { ...window.location, assign: assignMock },
    });
    const fetchSpy = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ twoFactorRedirect: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    globalThis.fetch = fetchSpy as typeof fetch;

    render(
      <SignInForm ownerName="Alex Rivera" siteDomain="alexrivera.dev" nextPath="/admin/seo" />,
    );

    await user.type(screen.getByLabelText("Email"), "owner@example.com");
    await user.type(screen.getByLabelText("Password"), "correct horse battery staple");
    await user.click(screen.getByRole("checkbox")); // uncheck rememberMe -> false
    await user.click(screen.getByRole("button", { name: /Sign in/i }));

    await waitFor(() =>
      expect(assignMock).toHaveBeenCalledWith("/admin/sign-in/code?next=%2Fadmin%2Fseo"),
    );
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const body = JSON.parse(String(fetchSpy.mock.calls[0]?.[1]?.body));
    expect(body).toEqual({
      email: "owner@example.com",
      password: "correct horse battery staple",
      rememberMe: false,
    });
  });

  it("[AUTH-024] SignInForm displays retry countdown on 429 rate_limited", async () => {
    const user = userEvent.setup();
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: { code: "rate_limited", message: "Too many" } }), {
        status: 429,
        headers: { "content-type": "application/json", "retry-after": "42" },
      }),
    ) as typeof fetch;

    render(<SignInForm ownerName="Alex Rivera" siteDomain="alexrivera.dev" nextPath="/admin" />);
    await user.type(screen.getByLabelText("Email"), "owner@example.com");
    await user.type(screen.getByLabelText("Password"), "wrong password");
    await user.click(screen.getByRole("button", { name: /Sign in/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent("42s");
    expect(screen.getByRole("button", { name: /42s/i })).toBeDisabled();
  });

  it("[AUTH-022] [AUTH-023] [AUTH-025] TwoFactorForm supports OTP paste, keyboard backspace, recovery toggle and axe", async () => {
    const user = userEvent.setup();
    const { container } = render(<TwoFactorForm siteDomain="alexrivera.dev" nextPath="/admin" />);

    const digit1 = screen.getByLabelText("Digit 1 of 6");
    const digit2 = screen.getByLabelText("Digit 2 of 6");
    fireEvent.paste(digit1, {
      clipboardData: { getData: () => "123456" },
    });
    expect(digit1).toHaveValue("1");
    expect(screen.getByLabelText("Digit 6 of 6")).toHaveValue("6");
    expect(screen.getByRole("button", { name: "Verify" })).toBeEnabled();

    await user.click(digit2);
    await user.keyboard("{Backspace}");
    expect(digit2).toHaveValue("");

    await user.click(screen.getByRole("button", { name: "Use a recovery code" }));
    expect(screen.getByLabelText("Recovery code")).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });
  it("[AUTH-060] [AUTH-061] the code screen offers a passkey; passkey-only hides the 6-digit boxes", async () => {
    const user = userEvent.setup();
    const { container, unmount } = render(
      <TwoFactorForm
        siteDomain="example.test"
        nextPath="/admin"
        methods={{ totp: true, passkey: true }}
      />,
    );
    expect(screen.getByRole("group", { name: "6-digit verification code" })).toBeVisible();
    expect(screen.getByText("Lost your phone?")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Use a passkey" }));
    expect(screen.getByRole("heading", { name: "Use your passkey" })).toBeVisible();
    expect(screen.queryByRole("group", { name: "6-digit verification code" })).toBeNull();
    expect(screen.getByRole("button", { name: "Use 6-digit code" })).toBeVisible();
    expect(await axe(container)).toHaveNoViolations();
    unmount();

    render(
      <TwoFactorForm
        siteDomain="example.test"
        nextPath="/admin"
        methods={{ totp: false, passkey: true }}
      />,
    );
    expect(screen.getByRole("heading", { name: "Use your passkey" })).toBeVisible();
    expect(screen.queryByRole("group", { name: "6-digit verification code" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Use 6-digit code" })).toBeNull();
    expect(screen.getByRole("button", { name: "Use a recovery code" })).toBeVisible();
  });

  it("[AUTH-060] a failed passkey prompt shows the error and keeps the screen", async () => {
    const user = userEvent.setup();
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ code: "INVALID_TWO_FACTOR_COOKIE", message: "x" }), {
        status: 401,
        headers: { "content-type": "application/json" },
      }),
    ) as typeof fetch;
    render(
      <TwoFactorForm
        siteDomain="example.test"
        nextPath="/admin"
        methods={{ totp: false, passkey: true }}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Use a passkey" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The passkey couldn't be verified");
  });
});
