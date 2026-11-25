import { Hono } from "hono";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "@/server/app";
import { createDb } from "@/server/db/client";
import type { AppEnv } from "@/server/middleware";
import { assertTrustedOrigins, boundedRateLimitKey, createAuth } from "../server/auth";
import { requireOwner } from "../server/require-owner";

// Never connected: nothing here reaches the database.
const { db } = createDb("postgres://nobody:nothing@127.0.0.1:1/none");
const make = () =>
  createAuth({
    db,
    secret: "s".repeat(40),
    baseURL: "http://localhost:3000",
    trustedOrigins: ["https://site.example/", "http://localhost:3000"],
    production: false,
  });

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("trusted origins are exactly the two derived ones", () => {
  it("[AUTH-009] accepts BETTER_AUTH_URL and NEXT_PUBLIC_SITE_URL origins, deduplicated", async () => {
    vi.stubEnv("BETTER_AUTH_TRUSTED_ORIGINS", "");
    await expect(assertTrustedOrigins(make())).resolves.toBeUndefined();
  });

  it("[AUTH-009] fails closed when BETTER_AUTH_TRUSTED_ORIGINS adds an origin", async () => {
    vi.stubEnv("BETTER_AUTH_TRUSTED_ORIGINS", "https://evil.example");
    const auth = make();
    await expect(assertTrustedOrigins(auth)).rejects.toThrow(/https:\/\/evil\.example/);

    vi.spyOn(console, "error").mockImplementation(() => {});
    const app = createApp({ auth: () => auth });
    expect((await app.request("/api/auth/get-session")).status).toBe(500);
    const guarded = new Hono<AppEnv>().get(
      "/x",
      requireOwner(() => auth),
      (c) => c.json({}),
    );
    await expect(guarded.request("/x")).resolves.toHaveProperty("status", 500);
  });
});

describe("rate-limit keys", () => {
  it("[AUTH-005] keep the limited paths and collapse every other path to one bounded key", () => {
    expect(boundedRateLimitKey("10.0.0.1|/sign-in/email")).toBe("10.0.0.1|/sign-in/email");
    expect(boundedRateLimitKey("10.0.0.1|/two-factor/verify-totp")).toBe(
      "10.0.0.1|/two-factor/verify-totp",
    );
    expect(boundedRateLimitKey(`10.0.0.1|/${"x".repeat(5000)}`)).toBe("10.0.0.1|other");
    expect(boundedRateLimitKey("10.0.0.1|/get-session")).toBe("10.0.0.1|other");
    const longIp = boundedRateLimitKey(`${"f".repeat(500)}|/sign-in/email`);
    expect(longIp.length).toBeLessThan(100);
    expect(longIp.endsWith("|/sign-in/email")).toBe(true);
  });
});
