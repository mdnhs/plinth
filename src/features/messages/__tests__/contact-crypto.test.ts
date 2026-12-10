import { createHmac, hkdfSync } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

// Counts HKDF derivations, to prove the process-wide keys are derived once.
const derivations = vi.hoisted(() => ({ count: 0 }));
vi.mock("node:crypto", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:crypto")>();
  return {
    ...actual,
    hkdfSync: (...args: Parameters<typeof actual.hkdfSync>) => {
      derivations.count += 1;
      return actual.hkdfSync(...args);
    },
  };
});

const {
  CONTACT_IP_INFO,
  CONTACT_TOKEN_INFO,
  CONTACT_TOKEN_MAX_AGE_MS,
  CONTACT_TOKEN_MIN_AGE_MS,
  createContactCrypto,
} = await import("../lib/contact-crypto");

const SECRET = "test-secret-test-secret-test-secret-0001";
const T0 = Date.UTC(2026, 11, 10, 12, 0, 0);

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("contact crypto", () => {
  it("[MSG-012] the client key is an HMAC-SHA256 with an HKDF key (info plinth-contact-ip-v1), never the address", () => {
    expect(CONTACT_IP_INFO).toBe("plinth-contact-ip-v1");
    const crypto = createContactCrypto(SECRET);
    const key = Buffer.from(hkdfSync("sha256", SECRET, Buffer.alloc(0), CONTACT_IP_INFO, 32));
    const expected = createHmac("sha256", key).update("203.0.113.7").digest("hex");
    expect(crypto.hashClientKey("203.0.113.7")).toBe(expected);
    expect(crypto.hashClientKey("203.0.113.7")).toMatch(/^[0-9a-f]{64}$/u);
    expect(crypto.hashClientKey("203.0.113.7")).not.toContain("203.0.113.7");
    expect(crypto.hashClientKey("203.0.113.8")).not.toBe(expected);
    // Another secret, another key: the hash cannot be recomputed without BETTER_AUTH_SECRET.
    expect(createContactCrypto(`${SECRET}x`).hashClientKey("203.0.113.7")).not.toBe(expected);
  });

  it("[MSG-012] the token and client keys come from distinct HKDF infos", () => {
    expect(CONTACT_TOKEN_INFO).toBe("plinth-contact-token-v1");
    const ipKey = Buffer.from(hkdfSync("sha256", SECRET, Buffer.alloc(0), CONTACT_IP_INFO, 32));
    const tokenKey = Buffer.from(
      hkdfSync("sha256", SECRET, Buffer.alloc(0), CONTACT_TOKEN_INFO, 32),
    );
    expect(ipKey.equals(tokenKey)).toBe(false);
    // The token's MAC uses the token key, not the IP key.
    const token = createContactCrypto(SECRET).signContactToken(T0);
    const bytes = Buffer.from(token, "base64url");
    const mac = createHmac("sha256", tokenKey).update(bytes.subarray(0, 24)).digest();
    expect(bytes.subarray(24).equals(mac)).toBe(true);
  });

  it("[MSG-012] the process-wide keys are derived once from BETTER_AUTH_SECRET", async () => {
    vi.stubEnv("BETTER_AUTH_SECRET", SECRET);
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://localhost:3000");
    vi.stubEnv("DATABASE_URL", "postgres://u:p@127.0.0.1:1/db");
    vi.resetModules();
    const fresh = await import("../lib/contact-crypto");
    const before = derivations.count;
    fresh.hashClientKey("198.51.100.1");
    const token = fresh.signContactToken(T0);
    fresh.verifyContactToken(token, T0 + 5_000);
    fresh.hashClientKey("198.51.100.2");
    expect(derivations.count - before).toBe(2);
    expect(fresh.hashClientKey("198.51.100.1")).toBe(
      createContactCrypto(SECRET).hashClientKey("198.51.100.1"),
    );
  });

  it("[MSG-020] a token is base64url of issuedAt, a 16-byte nonce and an HMAC, unique per call", () => {
    const crypto = createContactCrypto(SECRET);
    const a = crypto.signContactToken(T0);
    const b = crypto.signContactToken(T0);
    expect(a).toMatch(/^[A-Za-z0-9_-]{75}$/u);
    expect(a).not.toBe(b);
    const bytes = Buffer.from(a, "base64url");
    expect(bytes).toHaveLength(8 + 16 + 32);
    expect(Number(bytes.readBigUInt64BE(0))).toBe(T0);
  });

  it("[MSG-024] a token is valid from 3 seconds to 2 hours old and returns its nonce", () => {
    const crypto = createContactCrypto(SECRET);
    const token = crypto.signContactToken(T0);
    const nonce = Buffer.from(token, "base64url").subarray(8, 24).toString("hex");
    expect(crypto.verifyContactToken(token, T0 + CONTACT_TOKEN_MIN_AGE_MS)).toEqual({
      ok: true,
      nonce,
      issuedAt: T0,
    });
    expect(crypto.verifyContactToken(token, T0 + CONTACT_TOKEN_MAX_AGE_MS).ok).toBe(true);
  });

  it("[MSG-024] a token younger than three seconds (or from the future) is too fast", () => {
    const crypto = createContactCrypto(SECRET);
    const token = crypto.signContactToken(T0);
    expect(crypto.verifyContactToken(token, T0 + 2_999)).toEqual({ ok: false, reason: "too_fast" });
    expect(crypto.verifyContactToken(token, T0 - 60_000)).toEqual({
      ok: false,
      reason: "too_fast",
    });
  });

  it("[MSG-024] a token older than two hours is expired", () => {
    const crypto = createContactCrypto(SECRET);
    const token = crypto.signContactToken(T0);
    expect(crypto.verifyContactToken(token, T0 + CONTACT_TOKEN_MAX_AGE_MS + 1)).toEqual({
      ok: false,
      reason: "expired",
    });
  });

  it("[MSG-024] a forged, altered or foreign-key token fails the signature check", () => {
    const crypto = createContactCrypto(SECRET);
    const token = crypto.signContactToken(T0);
    const bytes = Buffer.from(token, "base64url");
    // Backdate issuedAt to pass the 3-second rule without the key.
    bytes.writeBigUInt64BE(BigInt(T0 - 10_000), 0);
    expect(crypto.verifyContactToken(bytes.toString("base64url"), T0)).toEqual({
      ok: false,
      reason: "signature",
    });
    const foreign = createContactCrypto(`${SECRET}-other`).signContactToken(T0);
    expect(crypto.verifyContactToken(foreign, T0 + 5_000)).toEqual({
      ok: false,
      reason: "signature",
    });
  });

  it("[MSG-024] a malformed token is refused before any crypto", () => {
    const crypto = createContactCrypto(SECRET);
    for (const bad of [
      undefined,
      null,
      42,
      "",
      "abc",
      "a".repeat(74),
      "!".repeat(75),
      "a".repeat(76),
    ]) {
      expect(crypto.verifyContactToken(bad, T0), String(bad)).toEqual({
        ok: false,
        reason: "malformed",
      });
    }
  });
});
