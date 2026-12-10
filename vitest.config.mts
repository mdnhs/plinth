import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

// TEST_DATABASE_URL is read from .env.test and falls back to the shell (CI exports it there). Safety does not
// come from ignoring the shell but from assertNotProduction plus the `_plinth_env` marker (src/server/db).
const BLOCKED_DATABASE_URL = "postgres://blocked:blocked@127.0.0.1:1/vitest_blocked";

function testEnv(): Record<string, string> {
  const env = loadEnv("test", process.cwd(), "");
  try {
    const fromFile = parseEnv(readFileSync(".env.test", "utf8")).TEST_DATABASE_URL;
    if (fromFile) env.TEST_DATABASE_URL = fromFile;
  } catch {}
  // loadEnv also reads .env.local, which names the owner's live database. No test may reach it through a
  // getDb() fallback, so DATABASE_URL is replaced by an address nothing listens on; the real URLs are kept
  // under test-only names for the reset guard (src/server/db/test-helpers.ts).
  env.PLINTH_VITEST_PRODUCTION_URL = env.DATABASE_URL ?? "";
  env.PLINTH_VITEST_PRODUCTION_URL_UNPOOLED = env.DATABASE_URL_UNPOOLED ?? "";
  env.DATABASE_URL = BLOCKED_DATABASE_URL;
  env.DATABASE_URL_UNPOOLED = BLOCKED_DATABASE_URL;
  return env;
}

export default defineConfig({
  plugins: [react()],
  resolve: {
    tsconfigPaths: true,
    // next/font is compiled by Next only; tests get class names from a stub (tests/stubs/next-font-google.ts).
    alias: {
      "next/font/google": fileURLToPath(
        new URL("./tests/stubs/next-font-google.ts", import.meta.url),
      ),
      // `server-only` throws outside Next's react-server condition; tests get an empty module.
      "server-only": fileURLToPath(new URL("./tests/stubs/server-only.ts", import.meta.url)),
    },
  },
  test: {
    // .env.test (git-ignored), or the shell in CI, supplies TEST_DATABASE_URL for integration tests.
    env: testEnv(),
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          environment: "node",
          include: [
            "src/**/*.test.ts",
            "scripts/**/*.test.ts",
            "tests/**/*.test.ts",
            "e2e/**/*.test.ts",
          ],
          exclude: ["src/**/*.db.test.ts", "**/node_modules/**"],
        },
      },
      {
        extends: true,
        test: {
          name: "db",
          environment: "node",
          // *.db.test.ts files touch the shared Neon test branch (resetTestDb empties every table), so they run
          // one file at a time, after the unit project.
          include: ["src/**/*.db.test.ts"],
          fileParallelism: false,
          sequence: { groupOrder: 1 },
        },
      },
      {
        extends: true,
        test: {
          name: "dom",
          environment: "jsdom",
          include: ["src/**/*.test.tsx"],
          setupFiles: ["./vitest.setup.ts"],
        },
      },
    ],
    coverage: { provider: "v8", include: ["src/**"], exclude: ["src/**/*.test.*"] },
  },
});
