// Runs database commands against the Neon `test` branch only, using TEST_DATABASE_URL from .env.test.
// Usage: node scripts/db-test.mjs migrate | seed | owner-create [flags] | owner-reset [flags]
import { spawnSync } from "node:child_process";
import pg from "pg";
import {
  assertNotProduction,
  markTestDatabase,
  MARKER_TABLE,
} from "../src/server/db/safe-target.mjs";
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
  // The test branch also gets the fictional sample profile (db-seed.mts checks the test marker again).
  result = spawnSync("pnpm", ["exec", "tsx", "scripts/db-seed.mts", "--sample"], {
    stdio: "inherit",
    env: { ...env, SEED_TARGET: "confirm" },
  });
} else if (command === "owner-create" || command === "owner-reset") {
  // Only a database that `db:migrate:test` marked as the test branch is accepted.
  const probe = new pg.Pool({ connectionString: url, max: 1, connectionTimeoutMillis: 5000 });
  const marked = await probe
    .query(`select 1 from ${MARKER_TABLE} where kind = 'test'`)
    .then((r) => r.rowCount === 1)
    .catch(() => false)
    .finally(() => probe.end().catch(() => {}));
  if (!marked) {
    console.error("refused: the database has no test marker (run `pnpm db:migrate:test`)");
    process.exit(1);
  }
  // BETTER_AUTH_SECRET and the two URLs come from .env.local (the local ones); only the database is swapped.
  result = spawnSync(
    "pnpm",
    [
      "exec",
      "tsx",
      `scripts/${command}.ts`,
      ...process.argv.slice(3),
      // The guards above (not production, marked test branch) already vouch for this host.
      "--env-process",
      "--confirm-host",
      new URL(url).host,
    ],
    {
      stdio: "inherit",
      env: { ...local, ...env },
    },
  );
} else {
  console.error("usage: db-test.mjs migrate | seed | owner-create | owner-reset");
  process.exit(1);
}
process.exit(result.status ?? 1);
