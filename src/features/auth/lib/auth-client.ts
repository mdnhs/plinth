// client: browser Better Auth client with 429 retry-after handling
"use client";

import { twoFactorClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient({
  basePath: "/api/auth",
  plugins: [twoFactorClient()],
});

export type AuthActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; kind: "invalid" | "error"; message: string }
  | { ok: false; kind: "rate_limited"; message: string; retryAfterSeconds: number }
  | { ok: false; kind: "network"; message: string };

function parseRetryAfter(header: string | null): number {
  if (!header) return 60;
  const seconds = Number(header);
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : 60;
}

async function postAuth<T>(
  path: string,
  body: Record<string, unknown>,
  invalidMessage: string,
): Promise<AuthActionResult<T>> {
  let response: Response;
  try {
    response = await fetch(`/api/auth${path}`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    return {
      ok: false,
      kind: "network",
      message: "Could not reach the server. Check your connection and try again.",
    };
  }

  if (response.status === 429) {
    const retryAfterSeconds = parseRetryAfter(response.headers.get("retry-after"));
    return {
      ok: false,
      kind: "rate_limited",
      retryAfterSeconds,
      message: `Too many attempts. Try again in ${retryAfterSeconds}s.`,
    };
  }

  let parsed: unknown;
  try {
    parsed = await response.json();
  } catch {
    parsed = undefined;
  }

  if (response.ok) {
    return { ok: true, data: parsed as T };
  }

  if (response.status === 400 || response.status === 401 || response.status === 403) {
    return { ok: false, kind: "invalid", message: invalidMessage };
  }

  return {
    ok: false,
    kind: "error",
    message: "Something went wrong. Please try again in a moment.",
  };
}

export async function signInWithEmail({
  email,
  password,
  rememberMe,
}: {
  email: string;
  password: string;
  rememberMe: boolean;
}): Promise<AuthActionResult<{ twoFactorRedirect?: boolean }>> {
  return postAuth(
    "/sign-in/email",
    { email, password, rememberMe },
    "Email or password is incorrect.",
  );
}

export async function verifyTotpCode(code: string): Promise<AuthActionResult<{ token?: string }>> {
  return postAuth(
    "/two-factor/verify-totp",
    { code },
    "That code isn't valid or has expired. Try again.",
  );
}

export async function verifyBackupCode(
  code: string,
): Promise<AuthActionResult<{ token?: string }>> {
  return postAuth(
    "/two-factor/verify-backup-code",
    { code },
    "That recovery code isn't valid or has already been used.",
  );
}

/**
 * Passkey as the second step (AUTH-045, AUTH-060): asks the server for request options bound to the pending
 * challenge, runs the browser prompt, and sends the assertion. A cancelled prompt is an `invalid` result.
 */
export async function verifyWithPasskey(): Promise<AuthActionResult<{ status?: boolean }>> {
  const invalid = "The passkey couldn't be verified. Try again or use another method.";
  const options = await postAuth<PublicKeyCredentialRequestOptionsJSON>(
    "/two-factor/passkey/options",
    {},
    invalid,
  );
  if (!options.ok) return options;
  let response: unknown;
  try {
    const { startAuthentication } = await import("@simplewebauthn/browser");
    response = await startAuthentication({ optionsJSON: options.data });
  } catch {
    return { ok: false, kind: "invalid", message: invalid };
  }
  return postAuth("/two-factor/verify-passkey", { response }, invalid);
}

type PublicKeyCredentialRequestOptionsJSON = Parameters<
  typeof import("@simplewebauthn/browser").startAuthentication
>[0]["optionsJSON"];
