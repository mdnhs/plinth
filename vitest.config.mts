import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

// TEST_DATABASE_URL is read from .env.test and falls back to the shell (CI exports it there). Safety does not
// come from ignoring the shell but from assertNotProduction plus the `_plinth_env` marker (src/server/db).
function testEnv(): Record<string, string> {
  const env = loadEnv("test", process.cwd(), "");
  try {
    const fromFile = parseEnv(readFileSync(".env.test", "utf8")).TEST_DATABASE_URL;
    if (fromFile) env.TEST_DATABASE_URL = fromFile;
  } catch {}
  return env;
}

// Suites that read or truncate the shared Neon test branch run one file at a time (resetTestDb empties every
// table, so parallel files would wipe each other's rows). Add a file here when it touches TEST_DATABASE_URL.
const dbSuites = [
  "src/server/db/base.test.ts",
  "src/server/db/health.test.ts",
  "src/server/rate-limit/postgres.test.ts",
  "src/server/secrets-store.test.ts",
];

export default defineConfig({
  plugins: [react()],
  resolve: { tsconfigPaths: true },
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
          exclude: [...dbSuites, "**/node_modules/**"],
        },
      },
      {
        extends: true,
        test: {
          name: "db",
          environment: "node",
          include: dbSuites,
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
