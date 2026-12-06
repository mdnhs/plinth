import { createHmac, timingSafeEqual } from "node:crypto";
import { generateRandomString, symmetricDecrypt, symmetricEncrypt } from "better-auth/crypto";
import { and, count, eq, ne } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import {
  passkey as passkeyTable,
  session as sessionTable,
  twoFactor as twoFactorTable,
  user as userTable,
} from "@/server/db/schema";

/** How a session passed the second factor (AUTH-044); null means password only. */
export type SecondFactorMethod = "totp" | "backup_code" | "passkey" | "enrolment";

/** Better Auth's secret configuration as `$context.secretConfig` gives it (string or versioned keys). */
export type SecretKey = Parameters<typeof symmetricEncrypt>[0]["key"];

export type FactorState = {
  /** A verified authenticator app (Better Auth treats a missing `verified` as verified). */
  totp: boolean;
  passkeys: number;
  /** A `two_factor` row exists, so backup codes are stored. */
  backupCodes: boolean;
};

/** A transaction of `Db` (factor changes run in one, under the per-user lock). */
export type DbTx = Parameters<Parameters<Db["transaction"]>[0]>[0];
/** The pool or a transaction: the factor helpers work in either. */
export type DbExecutor = Db | DbTx;

/**
 * Runs `fn` in a transaction that first locks the user's row (`SELECT ... FOR UPDATE`), so factor changes of one
 * user are serialized (AUTH-066): two concurrent removals cannot both see the other factor and leave backup codes
 * (or no codes) behind, and the passkey limit is checked where the row is inserted (AUTH-067).
 */
export async function withFactorLock<T>(
  db: Db,
  userId: string,
  fn: (tx: DbTx) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx
      .select({ id: userTable.id })
      .from(userTable)
      .where(eq(userTable.id, userId))
      .for("update");
    return fn(tx);
  });
}

export async function readFactorState(db: DbExecutor, userId: string): Promise<FactorState> {
  const [[row], [keys]] = await Promise.all([
    db
      .select({ verified: twoFactorTable.verified })
      .from(twoFactorTable)
      .where(eq(twoFactorTable.userId, userId))
      .limit(1),
    db.select({ n: count() }).from(passkeyTable).where(eq(passkeyTable.userId, userId)),
  ]);
  return {
    totp: Boolean(row) && row!.verified !== false,
    passkeys: Number(keys?.n ?? 0),
    backupCodes: Boolean(row),
  };
}

export const hasSecondFactor = (state: FactorState) => state.totp || state.passkeys > 0;

/**
 * Keeps Better Auth's `twoFactorEnabled` equal to "has a verified TOTP or a passkey" (AUTH-043): the twoFactor
 * plugin fires the sign-in challenge on that flag alone, so a passkey-only account must have it set too.
 */
export async function syncTwoFactorEnabled(db: DbExecutor, userId: string): Promise<FactorState> {
  const state = await readFactorState(db, userId);
  await db
    .update(userTable)
    .set({ twoFactorEnabled: hasSecondFactor(state) })
    .where(eq(userTable.id, userId));
  return state;
}

export async function markSessionSecondFactor(
  db: DbExecutor,
  sessionId: string,
  method: SecondFactorMethod,
): Promise<void> {
  await db.update(sessionTable).set({ secondFactor: method }).where(eq(sessionTable.id, sessionId));
}

export async function readSessionSecondFactor(db: Db, sessionId: string): Promise<string | null> {
  const [row] = await db
    .select({ secondFactor: sessionTable.secondFactor })
    .from(sessionTable)
    .where(eq(sessionTable.id, sessionId))
    .limit(1);
  return row?.secondFactor ?? null;
}

/** Deletes every session of the user except `keepSessionId` (a factor change signs other devices out). */
export async function revokeOtherSessions(
  db: DbExecutor,
  userId: string,
  keepSessionId: string,
): Promise<number> {
  const deleted = await db
    .delete(sessionTable)
    .where(and(eq(sessionTable.userId, userId), ne(sessionTable.id, keepSessionId)))
    .returning({ id: sessionTable.id });
  return deleted.length;
}

/** Ten single-use codes in Better Auth's format (`xxxxx-xxxxx`), and their encrypted JSON as the plugin stores it. */
export async function newBackupCodes(key: SecretKey): Promise<{ codes: string[]; stored: string }> {
  const codes = Array.from({ length: 10 }, () => {
    const raw = generateRandomString(10, "a-z", "0-9", "A-Z");
    return `${raw.slice(0, 5)}-${raw.slice(5)}`;
  });
  return { codes, stored: await symmetricEncrypt({ key, data: JSON.stringify(codes) }) };
}

/** An encrypted empty code list: a `two_factor` row whose backup codes accept nothing. */
export async function noBackupCodes(key: SecretKey): Promise<string> {
  return symmetricEncrypt({ key, data: "[]" });
}

/** A new TOTP secret as Better Auth generates it (32 random characters), plaintext and encrypted. */
export async function newTotpSecret(key: SecretKey): Promise<{ secret: string; stored: string }> {
  const secret = generateRandomString(32);
  return { secret, stored: await symmetricEncrypt({ key, data: secret }) };
}

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const BASE32_PREFIX = "base32:";

export function base32Encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(input: string): Buffer {
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of input.replace(/=+$/, "").toUpperCase()) {
    const index = BASE32.indexOf(char);
    if (index === -1) throw new Error("invalid base32");
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** The HMAC key of a stored secret, as Better Auth's TOTP uses it (UTF-8 bytes, or decoded `base32:` imports). */
function secretBytes(secret: string): Buffer {
  return secret.startsWith(BASE32_PREFIX)
    ? base32Decode(secret.slice(BASE32_PREFIX.length))
    : Buffer.from(secret, "utf8");
}

/** `otpauth://` URI and the manual key (base32) for an authenticator app (SHA-1, 6 digits, 30 s). */
export function totpUri(
  secret: string,
  issuer: string,
  account: string,
): { uri: string; manualKey: string } {
  const manualKey = base32Encode(secretBytes(secret));
  const label = encodeURIComponent(`${issuer}:${account}`);
  const params = new URLSearchParams({
    secret: manualKey,
    issuer,
    algorithm: "SHA1",
    digits: "6",
    period: "30",
  });
  return { uri: `otpauth://totp/${label}?${params.toString()}`, manualKey };
}

function hotp(key: Buffer, counter: number): string {
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac("sha1", key).update(message).digest();
  const offset = hmac[hmac.length - 1]! & 0x0f;
  return ((hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).toString().padStart(6, "0");
}

/** RFC 6238 check with one period of drift either way (Better Auth's window), constant-time per candidate. */
export function verifyTotpCode(secret: string, code: string, now = Date.now()): boolean {
  if (!/^\d{6}$/.test(code)) return false;
  const key = secretBytes(secret);
  const step = Math.floor(now / 1000 / 30);
  let ok = false;
  for (const drift of [-1, 0, 1]) {
    const expected = Buffer.from(hotp(key, step + drift));
    if (timingSafeEqual(expected, Buffer.from(code))) ok = true;
  }
  return ok;
}

export async function decryptSecret(key: SecretKey, stored: string): Promise<string> {
  return symmetricDecrypt({ key, data: stored });
}
