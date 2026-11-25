import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import boundaries from "eslint-plugin-boundaries";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/**/*.{ts,tsx}"],
    plugins: { boundaries },
    settings: {
      "import/resolver": { typescript: { alwaysTryTypes: true } },
      "boundaries/elements": [
        { type: "app", pattern: "src/app/**" },
        { type: "feature", pattern: "src/features/*", capture: ["feature"] },
        { type: "server", pattern: "src/server/**" },
        { type: "shared", pattern: "src/shared/**" },
      ],
    },
    rules: {
      "boundaries/dependencies": [
        "error",
        {
          default: "disallow",
          policies: [
            {
              from: { element: { type: "app" } },
              allow: { to: { element: { type: ["app", "server", "shared"] } } },
            },
            {
              from: { element: { type: "feature" } },
              allow: { to: { element: { type: ["server", "shared"] } } },
            },
            {
              from: { element: { type: "server" } },
              allow: { to: { element: { type: ["server", "shared"] } } },
            },
            {
              from: { element: { type: "shared" } },
              allow: { to: { element: { type: "shared" } } },
            },
            // features are reachable only through their public index
            {
              from: { element: { type: ["app", "server", "feature"] } },
              allow: {
                to: { element: { type: "feature", fileInternalPath: "index.(ts|tsx)" } },
              },
            },
            // a feature may import its own files freely
            {
              from: { element: { type: "feature" } },
              allow: {
                to: {
                  element: {
                    type: "feature",
                    captured: { feature: "{{ from.captured.feature }}" },
                  },
                },
              },
            },
          ],
        },
      ],
      "no-restricted-properties": [
        "error",
        {
          object: "process",
          property: "env",
          message: "Read configuration through src/server/env.ts, never process.env directly.",
        },
      ],
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/shared/ui/icon/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@hugeicons/*"],
              message: "Import icons only through src/shared/ui/icon (the Icon wrapper).",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["e2e/design-system/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@playwright/test",
              importNames: ["test"],
              message:
                "Import test from e2e/support/gallery-test: its page waits for the gallery to hydrate.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/server/env.ts", "src/server/db/test-helpers.ts", "**/*.test.{ts,tsx}"],
    rules: { "no-restricted-properties": "off" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    ".claude/**",
    "scripts/__fixtures__/**",
    ".agents/**",
    ".superpowers/**",
    "coverage/**",
    "playwright-report/**",
    "test-results/**",
  ]),
]);

export default eslintConfig;
