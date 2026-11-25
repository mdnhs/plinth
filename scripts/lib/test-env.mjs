// Reads TEST_DATABASE_URL from .env.test only (the migrate/seed/reset scripts are run by the owner locally,
// so a shell-exported value is ignored here). The vitest config instead falls back to the shell for CI.
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";

export function loadTestEnv() {
  const test = parseEnv(readFileSync(".env.test", "utf8"));
  if (!test.TEST_DATABASE_URL) {
    console.error("TEST_DATABASE_URL is missing from .env.test");
    process.exit(1);
  }
  // .env.local is read only so guards can compare against the production URLs.
  let local = {};
  try {
    local = parseEnv(readFileSync(".env.local", "utf8"));
  } catch {}
  return { test, local };
}

export function hostOf(url) {
  return new URL(url).host;
}
