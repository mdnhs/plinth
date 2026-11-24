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
  // Baselines come only from Figma (`pnpm figma:baselines`), never from the app: a missing baseline
  // fails instead of being written. `-u` still overrides this; do not use it for figma-baseline.
  updateSnapshots: "none",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  expect: {
    toHaveScreenshot: {
      animations: "disabled",
      caret: "hide",
      // Calibrated 2026-11-25 (DSN-010, docs/testing.md "Visual tolerance calibration"): per-pixel
      // threshold 0.01 still flags a one-step change of the lightest neutral (white -> zinc 50);
      // 2.4% of pixels covers the measured Figma-vs-Chrome text rasterization differences (max 2.39%).
      threshold: 0.01,
      maxDiffPixelRatio: 0.024,
    },
  },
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
