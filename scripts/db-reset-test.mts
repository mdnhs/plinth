// Empties the app tables of the Neon `test` branch. TEST_DATABASE_URL comes from .env.test only; the
// production URLs are read from .env.local for comparison. The guards in resetTestDb fail closed.
import { loadTestEnv } from "./lib/test-env.mjs";
import { resetTestDb } from "../src/server/db/test-helpers";

const { test, local } = loadTestEnv() as {
  test: Record<string, string | undefined>;
  local: Record<string, string | undefined>;
};
const defined = Object.fromEntries(
  Object.entries({
    NODE_ENV: "test",
    TEST_DATABASE_URL: test.TEST_DATABASE_URL,
    DATABASE_URL: local.DATABASE_URL ?? process.env.DATABASE_URL,
    DATABASE_URL_UNPOOLED: local.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL_UNPOOLED,
  }).filter(([, value]) => value !== undefined),
);
Object.assign(process.env, defined);
await resetTestDb();
console.log("test database reset");
