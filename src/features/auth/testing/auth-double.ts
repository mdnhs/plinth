import { bindAuthDeps } from "../server/auth";
import { relyingPartyFrom } from "../server/webauthn";

/**
 * Registers a hand-made auth object (an `api.getSession` double) with the guards: every session it returns counts
 * as an owner session, and no database is ever touched (a database read throws). For route tests that do not test
 * the access rule itself (AUTH-044 has its own DB tests).
 */
export function ownerAuthDouble<T extends object>(auth: T, baseURL = "http://localhost:3000"): T {
  const noDb = new Proxy(
    {},
    {
      get() {
        throw new Error("the auth double has no database");
      },
    },
  );
  bindAuthDeps(auth, {
    db: noDb as never,
    rp: relyingPartyFrom(baseURL, "Plinth"),
    sessionAllowed: async () => true,
  });
  return auth;
}
