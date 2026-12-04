import { createDb } from "../src/server/db/client";
import { MARKER_TABLE } from "../src/server/db/safe-target.mjs";
import { seed } from "../src/server/db/seed";
import { seedSample } from "../src/server/db/seed-sample";

// Seeds the database named by DATABASE_URL. It needs an explicit target: either an env file loaded with
// node's --env-file, or SEED_TARGET=confirm. `pnpm db:seed:test` seeds the Neon test branch.
//
// Default (`pnpm db:seed`, safe for production): neutral settings and layout rows only, no profile and no identity.
// `--sample` also inserts the fictional sample profile (tests and local development); it is refused on any database
// that does not carry the test marker written by `pnpm db:migrate:test`, so it can never reach production.
const explicit =
  process.env.SEED_TARGET === "confirm" ||
  process.execArgv.some((arg) => arg.startsWith("--env-file"));
if (!explicit) {
  throw new Error(
    "Refusing to seed without an explicit target: use `pnpm db:seed:test`, or set SEED_TARGET=confirm (or load an env file with --env-file).",
  );
}
const sample = process.argv.slice(2).includes("--sample");
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
console.log(`seeding host ${new URL(url).host}${sample ? " (with sample profile)" : ""}`);
const { db, pool } = createDb(url);
try {
  if (sample) {
    const marked = await pool
      .query(`select 1 from ${MARKER_TABLE} where kind = 'test'`)
      .then((r) => r.rowCount === 1)
      .catch(() => false);
    if (!marked) {
      throw new Error(
        "Refusing to seed the sample profile: the database has no test marker (sample data is for the test branch only).",
      );
    }
  }
  await seed(db);
  if (sample) await seedSample(db);
  console.log("seed complete");
} finally {
  await pool.end();
}
