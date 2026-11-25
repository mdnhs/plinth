import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { assertNotProduction } from "../../src/server/db/safe-target.mjs";

function readEnvFile(path: string): Record<string, string | undefined> {
  try {
    return parseEnv(readFileSync(path, "utf8"));
  } catch {
    return {};
  }
}

/**
 * TEST_DATABASE_URL for the e2e production server, from .env.test or the shell (CI), like Vitest. Undefined when
 * there is none (the server then keeps its own DATABASE_URL and the platform specs skip). Throws when the URL
 * points at a known production endpoint (.env.local or the shell), the same fail-closed guard as resetTestDb.
 */
export function e2eTestDatabaseUrl(): string | undefined {
  const testUrl = readEnvFile(".env.test").TEST_DATABASE_URL ?? process.env.TEST_DATABASE_URL;
  if (!testUrl) return undefined;
  const local = readEnvFile(".env.local");
  assertNotProduction({
    testUrl,
    productionUrls: [
      local.DATABASE_URL ?? process.env.DATABASE_URL,
      local.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL_UNPOOLED,
    ],
  });
  return testUrl;
}
