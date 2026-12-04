import { defineConfig, devices } from "@playwright/test";
import { devOrigin, devPort, e2eAuthSecret, prodOrigin, prodPort } from "./e2e/support/servers";
import { assertE2eDatabaseReady, e2eTestDatabaseUrl } from "./e2e/support/test-db";
import { viewports } from "./e2e/support/viewports";

// The production server runs against the Neon test branch (never the .env.local database), so the platform
// specs can save settings through the admin API and read them back from the built site (SET-009..012). Its
// build prerenders the public static shell from that database, so the branch must be migrated
// (`pnpm db:migrate:test`). Without a test URL the server uses the inherited DATABASE_URL (shell or .env.local),
// which must then be migrated too; the platform theme specs skip. Playwright starts no test until every webServer
// is up, so an unusable database stops the whole run: assertE2eDatabaseReady says so up front.
const testDatabaseUrl = e2eTestDatabaseUrl();
assertE2eDatabaseReady(testDatabaseUrl);
const productionServerEnv: Record<string, string> = {
  ...(process.env as Record<string, string>),
  BETTER_AUTH_URL: prodOrigin,
  NEXT_PUBLIC_SITE_URL: prodOrigin,
  BETTER_AUTH_SECRET: e2eAuthSecret,
  ...(testDatabaseUrl ? { DATABASE_URL: testDatabaseUrl } : {}),
};

// The dev server (gallery) gets the test branch too, so no e2e server ever holds a connection string to the
// .env.local database (Next does not override variables already set in the environment).
const devServerEnv: Record<string, string> = {
  ...(process.env as Record<string, string>),
  ...(testDatabaseUrl ? { DATABASE_URL: testDatabaseUrl } : {}),
};

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.spec.ts",
  // Figma reference images live here, one folder per project: toHaveScreenshot("x.png") in project P
  // reads e2e/figma-baseline/P/x.png, the file `pnpm figma:baselines` writes for a manifest entry
  // { name: "x", project: "P" }.
  snapshotPathTemplate: "{testDir}/figma-baseline/{projectName}/{arg}{ext}",
  // Baselines come only from Figma (`pnpm figma:baselines`), never from the app. The Figma helper only
  // reads them; this also stops a stray toHaveScreenshot from writing one.
  updateSnapshots: "none",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  // No global screenshot tolerance: Figma comparisons go through expectScreenshotMatchesFigma
  // (e2e/support/figma-screenshot.ts), which masks text and counts differing pixels (DSN-010).
  expect: { toHaveScreenshot: { animations: "disabled", caret: "hide" } },
  use: { baseURL: prodOrigin, trace: "retain-on-failure" },
  projects: [
    // Design-system specs (gallery, strict and visual layers) against the dev server, where the
    // /dev/components gallery exists. Components are viewport-independent: 1440x900 only.
    {
      name: "design-system",
      testMatch: "design-system/**/*.spec.ts",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
        baseURL: devOrigin,
      },
    },
    ...Object.entries(viewports).map(([name, viewport]) => ({
      name,
      testIgnore: "design-system/**",
      use: {
        ...devices["Desktop Chrome"],
        viewport,
        ...(name === "mobile-390" ? { isMobile: true, hasTouch: true } : {}),
      },
    })),
  ],
  webServer: [
    {
      command: `pnpm build && pnpm start --port ${prodPort}`,
      url: prodOrigin,
      env: productionServerEnv,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
    {
      command: `pnpm dev --port ${devPort}`,
      env: devServerEnv,
      // Readiness on the gallery (the dev server's pages read the test branch, like the production server).
      url: `${devOrigin}/dev/components`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
