import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

// TEST_DATABASE_URL comes from .env.test only: a shell-exported value is ignored, like scripts/lib/test-env.mjs.
function testEnv(): Record<string, string> {
  const env = loadEnv("test", process.cwd(), "");
  delete env.TEST_DATABASE_URL;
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
    // .env.test (git-ignored) supplies TEST_DATABASE_URL for integration tests.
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
