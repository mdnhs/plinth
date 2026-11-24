import { describe, expect, it, vi } from "vitest";
import { parseEnv } from "./env";

const valid = {
  BETTER_AUTH_SECRET: "x".repeat(32),
  BETTER_AUTH_URL: "http://localhost:3000",
  NEXT_PUBLIC_SITE_URL: "https://example.com/",
  DATABASE_URL: "postgresql://user:pass@host/db",
};

describe("parseEnv", () => {
  it("[ENV-001] parses the four variables and strips trailing slashes from URLs", () => {
    expect(parseEnv(valid)).toEqual({ ...valid, NEXT_PUBLIC_SITE_URL: "https://example.com" });
  });

  it.each(Object.keys(valid))("[ENV-002] a missing %s names the variable in the error", (name) => {
    const source: Record<string, string | undefined> = { ...valid };
    delete source[name];
    expect(() => parseEnv(source)).toThrow(name);
  });

  it("[ENV-006] rejects empty values and a secret shorter than 32 characters", () => {
    expect(() => parseEnv({ ...valid, DATABASE_URL: "" })).toThrow("DATABASE_URL");
    expect(() => parseEnv({ ...valid, BETTER_AUTH_SECRET: "x".repeat(10) })).toThrow(
      "BETTER_AUTH_SECRET",
    );
  });

  it("[ENV-007] rejects malformed or non-http URLs and non-postgres database URLs", () => {
    expect(() => parseEnv({ ...valid, BETTER_AUTH_URL: "not a url" })).toThrow("BETTER_AUTH_URL");
    expect(() => parseEnv({ ...valid, NEXT_PUBLIC_SITE_URL: "ftp://example.com" })).toThrow(
      "NEXT_PUBLIC_SITE_URL",
    );
    expect(() => parseEnv({ ...valid, DATABASE_URL: "mysql://u:p@h/d" })).toThrow("DATABASE_URL");
  });

  it("[ENV-008] ignores unknown variables and does not return them", () => {
    const result = parseEnv({ ...valid, SOMETHING_ELSE: "1" });
    expect(Object.keys(result).sort()).toEqual(Object.keys(valid).sort());
  });

  it("[ENV-009] reports every invalid variable in one error", () => {
    expect(() => parseEnv({})).toThrow(
      /BETTER_AUTH_SECRET.*BETTER_AUTH_URL.*NEXT_PUBLIC_SITE_URL.*DATABASE_URL/s,
    );
  });
});

describe("isProduction", () => {
  it.each([
    ["production", true],
    ["development", false],
    ["test", false],
  ])("[DSN-009] NODE_ENV=%s gives isProduction %s", async (value, expected) => {
    vi.resetModules();
    vi.stubEnv("NODE_ENV", value);
    try {
      const { isProduction } = await import("./env");
      expect(isProduction).toBe(expected);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
