import { createHmac, hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";
import { getEnv } from "@/server/env";

/** HKDF `info` of the timing-token key (MSG-020). */
export const CONTACT_TOKEN_INFO = "plinth-contact-token-v1";
/** HKDF `info` of the client-key HMAC key (MSG-012, MSG-022). */
export const CONTACT_IP_INFO = "plinth-contact-ip-v1";

/** A token younger than this is refused as too fast (MSG-024). */
export const CONTACT_TOKEN_MIN_AGE_MS = 3_000;
/** A token older than this is refused as expired (MSG-024): the `contactNonce` window. */
export const CONTACT_TOKEN_MAX_AGE_MS = 2 * 60 * 60 * 1000;

const ISSUED_BYTES = 8;
const NONCE_BYTES = 16;
const MAC_BYTES = 32;
const TOKEN_BYTES = ISSUED_BYTES + NONCE_BYTES + MAC_BYTES;
// base64url without padding of 56 bytes.
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{75}$/u;

export type ContactTokenCheck =
  | { ok: true; nonce: string; issuedAt: number }
  | { ok: false; reason: "signature" | "too_fast" | "expired" | "malformed" };

export type ContactCrypto = {
  /** A signed timing token (MSG-020): base64url of `issuedAt` (ms), a random 16-byte nonce and an HMAC-SHA256. */
  signContactToken(now?: number): string;
  /** Checks the signature and the age window (MSG-024); the nonce is returned so the caller can spend it once. */
  verifyContactToken(token: unknown, now?: number): ContactTokenCheck;
  /** HMAC-SHA256 (hex) of a client address (MSG-012): what the rate-limit table stores, never the address. */
  hashClientKey(key: string): string;
};

const derive = (secret: string, info: string) =>
  Buffer.from(hkdfSync("sha256", secret, Buffer.alloc(0), info, 32));

/** The contact helpers for one secret: two keys derived with HKDF-SHA256 and distinct `info` (MSG-012, MSG-020). */
export function createContactCrypto(secret: string): ContactCrypto {
  const tokenKey = derive(secret, CONTACT_TOKEN_INFO);
  const ipKey = derive(secret, CONTACT_IP_INFO);
  const mac = (payload: Buffer) => createHmac("sha256", tokenKey).update(payload).digest();
  return {
    signContactToken(now = Date.now()) {
      const payload = Buffer.alloc(ISSUED_BYTES + NONCE_BYTES);
      payload.writeBigUInt64BE(BigInt(Math.max(0, Math.floor(now))), 0);
      randomBytes(NONCE_BYTES).copy(payload, ISSUED_BYTES);
      return Buffer.concat([payload, mac(payload)]).toString("base64url");
    },
    verifyContactToken(token, now = Date.now()) {
      if (typeof token !== "string" || !TOKEN_PATTERN.test(token)) {
        return { ok: false, reason: "malformed" };
      }
      const bytes = Buffer.from(token, "base64url");
      if (bytes.length !== TOKEN_BYTES) return { ok: false, reason: "malformed" };
      const payload = bytes.subarray(0, ISSUED_BYTES + NONCE_BYTES);
      if (!timingSafeEqual(bytes.subarray(ISSUED_BYTES + NONCE_BYTES), mac(payload))) {
        return { ok: false, reason: "signature" };
      }
      const issuedAt = Number(payload.readBigUInt64BE(0));
      const age = now - issuedAt;
      // A token from the future (clock skew or forgery with the key) is never old enough.
      if (age < CONTACT_TOKEN_MIN_AGE_MS) return { ok: false, reason: "too_fast" };
      if (age > CONTACT_TOKEN_MAX_AGE_MS) return { ok: false, reason: "expired" };
      return {
        ok: true,
        nonce: payload.subarray(ISSUED_BYTES).toString("hex"),
        issuedAt,
      };
    },
    hashClientKey(key) {
      return createHmac("sha256", ipKey).update(key, "utf8").digest("hex");
    },
  };
}

let instance: ContactCrypto | undefined;

/** The process-wide helpers: keys derived once per process from `BETTER_AUTH_SECRET` (no new env var). */
function contactCrypto(): ContactCrypto {
  instance ??= createContactCrypto(getEnv().BETTER_AUTH_SECRET);
  return instance;
}

export const signContactToken = (now?: number): string => contactCrypto().signContactToken(now);
export const verifyContactToken = (token: unknown, now?: number): ContactTokenCheck =>
  contactCrypto().verifyContactToken(token, now);
export const hashClientKey = (key: string): string => contactCrypto().hashClientKey(key);
