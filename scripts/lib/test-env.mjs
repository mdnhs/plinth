// Reads TEST_DATABASE_URL from .env.test only. A shell-exported TEST_DATABASE_URL is ignored on purpose,
// so a stale or wrong exported value can never win over the file.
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
