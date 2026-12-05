import { authDeps, type Auth } from "./auth";
import { hasSecondFactor, readFactorState, readSessionSecondFactor } from "./factors";

export type OwnerSession = {
  owner: { id: string; email: string };
  sessionId: string;
  /** Set-Cookie headers of a session refresh (updateAge), to pass on. */
  headers: Headers;
};

/**
 * The one rule for admin access (AUTH-044): a valid session counts when the account has no second factor, or
 * when the session passed one (`session.second_factor`). `twoFactorEnabled` alone also demands it, so a flag and
 * factor rows that disagree fail closed. Used by requireOwner and the admin page guard.
 */
export async function resolveOwnerSession(
  auth: Auth,
  requestHeaders: Headers,
): Promise<OwnerSession | null> {
  const { headers, response } = await auth.api.getSession({
    headers: requestHeaders,
    returnHeaders: true,
  });
  if (!response) return null;
  const deps = authDeps(auth);
  const sessionId = response.session?.id as string | undefined;
  if (deps.sessionAllowed) {
    if (!(await deps.sessionAllowed(response.user.id, sessionId))) return null;
  } else {
    if (!sessionId) return null;
    const [state, passed] = await Promise.all([
      readFactorState(deps.db, response.user.id),
      readSessionSecondFactor(deps.db, sessionId),
    ]);
    const factorRequired = response.user.twoFactorEnabled === true || hasSecondFactor(state);
    if (factorRequired && !passed) return null;
  }
  return {
    owner: { id: response.user.id, email: response.user.email },
    sessionId: sessionId ?? "",
    headers,
  };
}

/** Second-factor methods offered to a pending sign-in (AUTH-060); null without a valid pending challenge. */
export async function pendingSecondFactorMethods(
  auth: Auth,
  requestHeaders: Headers,
): Promise<{ totp: boolean; passkey: boolean } | null> {
  try {
    return await auth.api.pendingSecondFactorMethods({ headers: requestHeaders });
  } catch {
    return null;
  }
}
