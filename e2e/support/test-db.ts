import { execFileSync } from "node:child_process";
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

/**
 * Fails fast, with a message that says what to do, when the production webServer's database cannot serve the build:
 * the build prerenders / from site_settings, and Playwright starts no test (gallery included) until every webServer
 * is up, so without this the whole run dies on an opaque build error. Runs in the runner process only.
 */
export function assertE2eDatabaseReady(testUrl: string | undefined): void {
  if (process.env.TEST_WORKER_INDEX !== undefined) return;
  const url = testUrl ?? process.env.DATABASE_URL ?? readEnvFile(".env.local").DATABASE_URL;
  const source = testUrl
    ? "TEST_DATABASE_URL (run `pnpm db:migrate:test`)"
    : "DATABASE_URL from the shell or .env.local, because no TEST_DATABASE_URL is set (add one to .env.test, or run `pnpm db:migrate` on that database)";
  if (!url)
    throw new Error(
      "pnpm e2e needs a database for the production build: set TEST_DATABASE_URL in .env.test.",
    );
  try {
    execFileSync("node", ["--no-warnings", "scripts/lib/probe-settings-table.mjs"], {
      env: { ...process.env, PROBE_DATABASE_URL: url },
      stdio: ["ignore", "ignore", "pipe"],
      encoding: "utf8",
    });
  } catch (error) {
    const reason = String((error as { stderr?: string }).stderr ?? "").trim() || "probe failed";
    throw new Error(
      `pnpm e2e cannot start: the production build prerenders / from site_settings, but the database it would use ` +
        `is not ready (${reason}). Database: ${source}.`,
    );
  }
}
