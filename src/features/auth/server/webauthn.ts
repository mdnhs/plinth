/**
 * WebAuthn relying party of the admin (AUTH-045, AUTH-053): the rpID and the only accepted origin come from
 * BETTER_AUTH_URL; never from the request, NEXT_PUBLIC_SITE_URL or trusted origins.
 */
export type RelyingParty = { rpID: string; origin: string; rpName: string };

export function relyingPartyFrom(baseURL: string, rpName: string): RelyingParty {
  const url = new URL(baseURL);
  return { rpID: url.hostname, origin: url.origin, rpName };
}

/** Transports are stored comma separated, like Better Auth's passkey plugin. */
export function parseTransports(value: string | null): AuthenticatorTransportFuture[] | undefined {
  if (!value) return undefined;
  const list = value.split(",").filter(Boolean) as AuthenticatorTransportFuture[];
  return list.length > 0 ? list : undefined;
}

type AuthenticatorTransportFuture =
  "ble" | "cable" | "hybrid" | "internal" | "nfc" | "smart-card" | "usb";

/** WebAuthn challenges live 5 minutes at most (and never past the pending sign-in challenge). */
export const WEBAUTHN_CHALLENGE_SECONDS = 5 * 60;
