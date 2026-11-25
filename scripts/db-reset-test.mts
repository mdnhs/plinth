// Empties the app tables of the Neon `test` branch. TEST_DATABASE_URL comes from .env.test only; the
// production URLs are read from .env.local for comparison. The guards in resetTestDb fail closed.
// @ts-expect-error plain .mjs helper without types
import { loadTestEnv } from "./lib/test-env.mjs";
import { resetTestDb } from "../src/server/db/test-helpers";

const { test, local } = loadTestEnv() as {
  test: Record<string, string | undefined>;
  local: Record<string, string | undefined>;
};
process.env.NODE_ENV = "test";
process.env.TEST_DATABASE_URL = test.TEST_DATABASE_URL;
process.env.DATABASE_URL = local.DATABASE_URL;
process.env.DATABASE_URL_UNPOOLED = local.DATABASE_URL_UNPOOLED;
await resetTestDb();
console.log("test database reset");
