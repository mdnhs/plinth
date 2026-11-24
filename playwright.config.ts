import { defineConfig, devices } from "@playwright/test";
import { viewports } from "./e2e/support/viewports";

const port = 3100;

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.spec.ts",
  // Figma reference images live here, one folder per viewport project.
  snapshotPathTemplate: "{testDir}/figma-baseline/{projectName}/{arg}{ext}",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  expect: { toHaveScreenshot: { animations: "disabled", caret: "hide" } },
  use: { baseURL: `http://localhost:${port}`, trace: "retain-on-failure" },
  projects: [
    ...Object.entries(viewports).map(([name, viewport]) => ({
      name,
      use: {
        ...devices["Desktop Chrome"],
        viewport,
        ...(name === "mobile-390" ? { isMobile: true, hasTouch: true } : {}),
      },
    })),
  ],
  webServer: {
    command: `pnpm build && pnpm start --port ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
