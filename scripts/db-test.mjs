// Runs database commands against the Neon `test` branch only, using TEST_DATABASE_URL from .env.test.
// Usage: node scripts/db-test.mjs migrate | seed
import { spawnSync } from "node:child_process";
import pg from "pg";
import { hostOf, loadTestEnv } from "./lib/test-env.mjs";

const { test, local } = loadTestEnv();
const url = test.TEST_DATABASE_URL;
const strip = (h) => h.replace(/^([^.]+)-pooler(?=\.)/, "$1");
for (const prod of [local.DATABASE_URL, local.DATABASE_URL_UNPOOLED]) {
  if (prod && strip(hostOf(prod)) === strip(hostOf(url))) {
    console.error("Refused: TEST_DATABASE_URL points at the same endpoint as the production URL.");
    process.exit(1);
  }
}
const env = { ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: url };
const [command] = process.argv.slice(2);
let result;
if (command === "migrate") {
  result = spawnSync("pnpm", ["exec", "drizzle-kit", "migrate"], { stdio: "inherit", env });
  if (result.status === 0) {
    const client = new pg.Client({ connectionString: url });
    await client.connect();
    await client.query("create table if not exists _plinth_env (kind text primary key)");
    await client.query("insert into _plinth_env (kind) values ('test') on conflict do nothing");
    await client.end();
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
