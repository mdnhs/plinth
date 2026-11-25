// Runs a drizzle-kit command against the Neon `test` branch only: reads .env.test (git-ignored)
// and points drizzle-kit at TEST_DATABASE_URL. Usage: node scripts/db-test.mjs migrate
import { spawnSync } from "node:child_process";

process.loadEnvFile(".env.test");
const url = process.env.TEST_DATABASE_URL;
if (!url) {
  console.error("TEST_DATABASE_URL is missing from .env.test");
  process.exit(1);
}
const result = spawnSync("pnpm", ["exec", "drizzle-kit", ...process.argv.slice(2)], {
  stdio: "inherit",
  env: { ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: url },
});
process.exit(result.status ?? 1);
