import { defineConfig, devices } from "@playwright/test";
import { viewports } from "./e2e/support/viewports";

const port = 3100;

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
  use: { baseURL: `http://localhost:${port}`, trace: "retain-on-failure" },
  projects: [
    // Design-system specs (gallery, strict and visual layers) against the dev server, where the
    // /dev/components gallery exists. Components are viewport-independent: 1440x900 only.
    {
      name: "design-system",
      testMatch: "design-system/**/*.spec.ts",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
        baseURL: "http://localhost:3101",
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
      command: `pnpm build && pnpm start --port ${port}`,
      url: `http://localhost:${port}`,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
    {
      command: "pnpm dev --port 3101",
      url: "http://localhost:3101",
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
