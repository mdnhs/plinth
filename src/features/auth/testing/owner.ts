import { createHmac, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { twoFactor as twoFactorTable, user as userTable } from "@/server/db/schema";
import { authDeps, type Auth } from "../server/auth";

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32Decode(input: string): Buffer {
  const clean = input.replace(/=+$/, "").toUpperCase();
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of clean) {
    const index = BASE32.indexOf(char);
    if (index === -1) throw new Error(`invalid base32 character ${char}`);
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** RFC 6238 TOTP (HMAC-SHA1, 30 s period, 6 digits), the parameters Better Auth's twoFactor plugin uses. */
export function totp(
  base32Secret: string,
  at: number = Date.now(),
  period = 30,
  digits = 6,
): string {
  const counter = Math.floor(at / 1000 / period);
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac("sha1", base32Decode(base32Secret)).update(message).digest();
  const offset = hmac[hmac.length - 1]! & 0x0f;
  const binary = (hmac.readUInt32BE(offset) & 0x7fffffff) % 10 ** digits;
  return binary.toString().padStart(digits, "0");
}

/** A valid code that is NOT accepted in the current +-1 period window. */
export function wrongTotp(base32Secret: string): string {
  const accepted = new Set(
    [-1, 0, 1].map((step) => totp(base32Secret, Date.now() + step * 30_000)),
  );
  for (let n = 0; ; n++) {
    const candidate = String(n).padStart(6, "0");
    if (!accepted.has(candidate)) return candidate;
  }
}

export function secretFromUri(uri: string): string {
  const secret = new URL(uri).searchParams.get("secret");
  if (!secret) throw new Error("otpauth URI has no secret");
  return secret;
}

/** Turns Set-Cookie headers into a Cookie request header (expired cookies dropped). */
export function cookiesFrom(res: Response | Headers, previous = ""): string {
  const headers = res instanceof Response ? res.headers : res;
  const jar = new Map<string, string>();
  for (const part of previous.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name) jar.set(name, rest.join("="));
  }
  for (const line of headers.getSetCookie()) {
    const [pair, ...attrs] = line.split(";");
    const [name, ...rest] = pair!.trim().split("=");
    const expired = attrs.some((a) => /^\s*max-age=0\s*$/i.test(a));
    if (!name) continue;
    if (expired) jar.delete(name);
    else jar.set(name, rest.join("="));
  }
  return [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
}

export const randomPassword = () => randomBytes(18).toString("base64url");
export const randomEmail = () => `owner-${randomBytes(6).toString("hex")}@example.test`;
/** A distinct client address per scenario, so rate-limit buckets never leak between tests. */
export const randomIp = () => `10.${[0, 0, 0].map(() => randomBytes(1)[0]! % 250).join(".")}`;

export type TestOwner = {
  id: string;
  email: string;
  password: string;
  secret: string;
  backupCodes: string[];
};

/**
 * Creates an owner directly (public sign-up is disabled) and enrols TOTP through the plugin's server API,
 * which is not rate limited, then activates it in the database like `owner:create` does: Better Auth's session
 * mode of `verify-totp` is refused (AUTH-064). Credentials are generated per run.
 */
export async function createTestOwner(auth: Auth): Promise<TestOwner> {
  const email = randomEmail();
  const password = randomPassword();
  const ctx = await auth.$context;
  const user = await ctx.internalAdapter.createUser(
    { email, name: "Owner", emailVerified: true },
    { method: "admin" },
  );
  await ctx.internalAdapter.linkAccount({
    userId: user.id,
    providerId: "credential",
    accountId: user.id,
    password: await ctx.password.hash(password),
  });
  const signIn = await auth.api.signInEmail({ body: { email, password }, returnHeaders: true });
  let cookie = cookiesFrom(signIn.headers);
  const enabled = await auth.api.enableTwoFactor({
    body: { password },
    headers: new Headers({ cookie }),
    returnHeaders: true,
  });
  cookie = cookiesFrom(enabled.headers, cookie);
  const { totpURI, backupCodes } = enabled.response as { totpURI: string; backupCodes: string[] };
  const secret = secretFromUri(totpURI);
  const { db } = authDeps(auth);
  await db.update(twoFactorTable).set({ verified: true }).where(eq(twoFactorTable.userId, user.id));
  await db.update(userTable).set({ twoFactorEnabled: true }).where(eq(userTable.id, user.id));
  await auth.api.signOut({ headers: new Headers({ cookie }) });
  return { id: user.id, email, password, secret, backupCodes };
}

/** Signs a test owner in through the server API (password, then TOTP) and returns the session Cookie header. */
export async function signInTestOwner(auth: Auth, owner: TestOwner): Promise<string> {
  const signIn = await auth.api.signInEmail({
    body: { email: owner.email, password: owner.password },
    returnHeaders: true,
  });
  let cookie = cookiesFrom(signIn.headers);
  const verified = await auth.api.verifyTOTP({
    body: { code: totp(owner.secret) },
    headers: new Headers({ cookie }),
    returnHeaders: true,
  });
  cookie = cookiesFrom(verified.headers, cookie);
  return cookie;
}
