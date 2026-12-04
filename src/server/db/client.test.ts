import { describe, expect, it } from "vitest";
import { createDb, normalizePgConnectionString } from "./client";

describe("database connection string SSL normalization", () => {
  it("upgrades sslmode=require|prefer|verify-ca to verify-full without altering channel_binding", () => {
    expect(
      normalizePgConnectionString(
        "postgresql://u:p@ep-cool-1234-pooler.aws.neon.tech/neondb?sslmode=require&channel_binding=require",
      ),
    ).toBe(
      "postgresql://u:p@ep-cool-1234-pooler.aws.neon.tech/neondb?sslmode=verify-full&channel_binding=require",
    );
    expect(normalizePgConnectionString("postgresql://u:p@host/db?sslmode=prefer")).toBe(
      "postgresql://u:p@host/db?sslmode=verify-full",
    );
  });

  it("preserves uselibpqcompat=true and non-URL inputs", () => {
    const compat = "postgresql://u:p@host/db?uselibpqcompat=true&sslmode=require";
    expect(normalizePgConnectionString(compat)).toBe(compat);
    expect(normalizePgConnectionString("not-a-url")).toBe("not-a-url");
  });

  it("initializes Pool for a Neon sslmode=require URL without emitting a deprecation warning", async () => {
    const warnings: string[] = [];
    const onWarn = (w: Error) => warnings.push(w.message);
    process.on("warning", onWarn);
    try {
      const { pool } = createDb(
        "postgresql://u:p@127.0.0.1:1/neondb?sslmode=require",
      );
      await pool.end();
    } finally {
      process.off("warning", onWarn);
    }
    expect(warnings.some((m) => /SECURITY WARNING|sslmode/i.test(m))).toBe(false);
  });
});

