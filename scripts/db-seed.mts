import { createDb } from "../src/server/db/client";
import { seed } from "../src/server/db/seed";

// Seeds the database named by DATABASE_URL. It needs an explicit target: either an env file loaded with
// node's --env-file, or SEED_TARGET=confirm. `pnpm db:seed:test` seeds the Neon test branch.
const explicit =
  process.env.SEED_TARGET === "confirm" ||
  process.execArgv.some((arg) => arg.startsWith("--env-file"));
if (!explicit) {
  throw new Error(
    "Refusing to seed without an explicit target: use `pnpm db:seed:test`, or set SEED_TARGET=confirm (or load an env file with --env-file).",
  );
}
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
console.log(`seeding host ${new URL(url).host}`);
const { db, pool } = createDb(url);
try {
  await seed(db);
  console.log("seed complete");
} finally {
  await pool.end();
}
