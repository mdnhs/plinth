// Runs database commands against the Neon `test` branch only, using TEST_DATABASE_URL from .env.test.
// Usage: node scripts/db-test.mjs migrate | seed
import { spawnSync } from "node:child_process";
import { assertNotProduction, markTestDatabase } from "../src/server/db/safe-target.mjs";
import { loadTestEnv } from "./lib/test-env.mjs";

const { test, local } = loadTestEnv();
const url = test.TEST_DATABASE_URL;
// Production URLs known from .env.local or the process environment; refuses when none is known.
const productionUrls = [
  local.DATABASE_URL ?? process.env.DATABASE_URL,
  local.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL_UNPOOLED,
];
try {
  assertNotProduction({ testUrl: url, productionUrls });
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
const env = { ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: url };
const [command] = process.argv.slice(2);
let result;
if (command === "migrate") {
  result = spawnSync("pnpm", ["exec", "drizzle-kit", "migrate"], { stdio: "inherit", env });
  if (result.status === 0) {
    await markTestDatabase(url, productionUrls);
    console.log("test marker written");
  }
} else if (command === "seed") {
  result = spawnSync("pnpm", ["exec", "tsx", "scripts/db-seed.mts"], {
    stdio: "inherit",
    env: { ...env, SEED_TARGET: "confirm" },
  });
} else {
  console.error("usage: db-test.mjs migrate | seed");
  process.exit(1);
}
process.exit(result.status ?? 1);
