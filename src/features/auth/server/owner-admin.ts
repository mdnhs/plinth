import { asc, eq } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { session as sessionTable, twoFactor, user as userTable } from "@/server/db/schema";
import { DEFAULT_ISSUER, type Auth } from "./auth";

export const MIN_PASSWORD_LENGTH = 12;

export type OwnerEnrolment = {
  /** `otpauth://` URI for the authenticator app (contains the TOTP secret; show once). */
  otpauthUri: string;
  /** One-time backup codes (show once). */
  backupCodes: string[];
};

export type OwnerAdminDeps = {
  auth: Auth;
  db: Db;
  /** Name shown in the authenticator app; the CLI passes the stored site title. Defaults to "Plinth". */
  issuer?: string;
};

function assertPassword(password: string): void {
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`The password must be at least ${MIN_PASSWORD_LENGTH} characters long`);
  }
}

/**
 * Starts from a clean second-factor state, signs in with the password through Better Auth's server API (not rate
 * limited, no HTTP), lets the twoFactor plugin generate the TOTP secret and backup codes, then marks enrolment as
 * finished. The owner proves possession of the secret at the first sign-in (the plugin's own verification step
 * needs a code that only the authenticator app can produce). Every session, including the one used here, is
 * deleted at the end.
 */
async function enrolTotp(
  { auth, db, issuer }: OwnerAdminDeps,
  owner: { id: string; email: string },
  password: string,
): Promise<OwnerEnrolment> {
  await db.delete(twoFactor).where(eq(twoFactor.userId, owner.id));
  await db.update(userTable).set({ twoFactorEnabled: false }).where(eq(userTable.id, owner.id));
  const signIn = await auth.api.signInEmail({
    body: { email: owner.email, password },
    returnHeaders: true,
  });
  const cookie = signIn.headers
    .getSetCookie()
    .map((line) => line.split(";")[0])
    .join("; ");
  const enabled = await auth.api.enableTwoFactor({
    body: { password, issuer: issuer?.trim() || DEFAULT_ISSUER, method: "totp" },
    headers: new Headers({ cookie }),
  });
  await db.update(twoFactor).set({ verified: true }).where(eq(twoFactor.userId, owner.id));
  await db.update(userTable).set({ twoFactorEnabled: true }).where(eq(userTable.id, owner.id));
  await db.delete(sessionTable).where(eq(sessionTable.userId, owner.id));
  if (enabled.method !== "totp") throw new Error("TOTP enrolment did not return a TOTP secret");
  return { otpauthUri: enabled.totpURI, backupCodes: enabled.backupCodes };
}

/**
 * Creates the single owner (public sign-up is disabled) and enrols TOTP, so the owner cannot sign in without a
 * code. Refuses when any user exists. The password is hashed by Better Auth, never returned or logged.
 */
export async function createOwner(
  input: { email: string; password: string },
  deps: OwnerAdminDeps,
): Promise<OwnerEnrolment> {
  const { auth, db } = deps;
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("A valid email is required");
  assertPassword(input.password);
  const existing = await db.select({ id: userTable.id }).from(userTable).limit(1);
  if (existing.length > 0) {
    throw new Error("An owner already exists; use owner:reset to replace the password and TOTP");
  }
  const ctx = await auth.$context;
  const created = await ctx.internalAdapter.createUser(
    { email, name: "Owner", emailVerified: true },
    { method: "admin" },
  );
  try {
    await ctx.internalAdapter.linkAccount({
      userId: created.id,
      providerId: "credential",
      accountId: created.id,
      password: await ctx.password.hash(input.password),
    });
    return await enrolTotp(deps, { id: created.id, email }, input.password);
  } catch (error) {
    // Leave no half-created owner behind (accounts, sessions and two_factor rows cascade).
    await db.delete(userTable).where(eq(userTable.id, created.id));
    throw error;
  }
}

/**
 * Replaces the owner's password and TOTP secret (new backup codes) and deletes all sessions. Refuses when no
 * owner exists. The password is hashed by Better Auth, never returned or logged.
 */
export async function resetOwner(
  input: { password: string },
  deps: OwnerAdminDeps,
): Promise<OwnerEnrolment> {
  const { auth, db } = deps;
  assertPassword(input.password);
  const [owner] = await db
    .select({ id: userTable.id, email: userTable.email })
    .from(userTable)
    .orderBy(asc(userTable.createdAt))
    .limit(1);
  if (!owner) throw new Error("No owner exists; use owner:create first");
  const ctx = await auth.$context;
  await db.delete(sessionTable).where(eq(sessionTable.userId, owner.id));
  await ctx.internalAdapter.updatePassword(owner.id, await ctx.password.hash(input.password));
  return enrolTotp(deps, owner, input.password);
}
