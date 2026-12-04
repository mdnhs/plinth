import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import boundaries from "eslint-plugin-boundaries";

const TEST_FILES = ["**/*.test.{ts,tsx}", "**/__tests__/**", "e2e/**"];
// A feature's test-only entry (src/features/<feature>/testing.ts) and its testing/ folder.
const TESTING_SUPPORT = ["src/features/*/testing.ts", "src/features/*/testing/**"];

const boundaryPolicies = [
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
  // features are reachable only through their public index (or browser-only client barrel)
  {
    from: { element: { type: ["app", "server", "feature"] } },
    allow: {
      to: { element: { type: "feature", fileInternalPath: "(index|client).(ts|tsx)" } },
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
];

// Production code must never import a feature's test-only entry (owner creation, sign-in helpers).
const testingImportBan = {
  group: ["@/features/*/testing", "@/features/*/testing/**", "**/testing", "**/testing/**"],
  message: "Test-only helpers: import a feature's testing entry only from test files.",
};
const hugeiconsBan = {
  group: ["@hugeicons/*"],
  message: "Import icons only through src/shared/ui/icon (the Icon wrapper).",
};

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
          policies: boundaryPolicies,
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
    ignores: ["src/shared/ui/icon/**", ...TEST_FILES, ...TESTING_SUPPORT],
    rules: {
      "no-restricted-imports": ["error", { patterns: [hugeiconsBan, testingImportBan] }],
    },
  },
  {
    files: [...TEST_FILES.map((glob) => `src/${glob}`), ...TESTING_SUPPORT],
    ignores: ["src/shared/ui/icon/**"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [hugeiconsBan] }],
    },
  },
  {
    files: ["scripts/**/*.{ts,mts,mjs,js}"],
    ignores: TEST_FILES,
    rules: {
      "no-restricted-imports": ["error", { patterns: [testingImportBan] }],
    },
  },
  // Test files may also reach another feature's test-only entry.
  {
    files: TEST_FILES.map((glob) => `src/${glob}`),
    rules: {
      "boundaries/dependencies": [
        "error",
        {
          default: "disallow",
          policies: [
            ...boundaryPolicies,
            {
              from: { element: { type: ["app", "server", "feature"] } },
              allow: { to: { element: { type: "feature", fileInternalPath: "testing.ts" } } },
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
    "src/features/cover-backgrounds/vendor/**",
    "coverage/**",
    "playwright-report/**",
    "test-results/**",
  ]),
]);

export default eslintConfig;
