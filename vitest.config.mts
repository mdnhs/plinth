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
