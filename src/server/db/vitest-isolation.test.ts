import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { describe, expect, it } from "vitest";

/** The vitest environment must never be able to reach the database named in .env.local (the owner's live data). */
function localUrls(): string[] {
  try {
    const env = parseEnv(readFileSync(".env.local", "utf8"));
    return [env.DATABASE_URL, env.DATABASE_URL_UNPOOLED].filter((url): url is string =>
      Boolean(url),
    );
  } catch {
    return [];
  }
}

describe("vitest database isolation", () => {
  it("[PLT-011] DATABASE_URL points nowhere reachable inside vitest", () => {
    expect(new URL(process.env.DATABASE_URL!).host).toBe("127.0.0.1:1");
    expect(new URL(process.env.DATABASE_URL_UNPOOLED!).host).toBe("127.0.0.1:1");
    for (const url of localUrls())
      expect([process.env.DATABASE_URL, process.env.DATABASE_URL_UNPOOLED]).not.toContain(url);
  });

  it("[PLT-011] the real production URLs stay available to the reset guard", () => {
    const kept = [
      process.env.PLINTH_VITEST_PRODUCTION_URL,
      process.env.PLINTH_VITEST_PRODUCTION_URL_UNPOOLED,
    ];
    for (const url of localUrls()) expect(kept).toContain(url);
  });
});
