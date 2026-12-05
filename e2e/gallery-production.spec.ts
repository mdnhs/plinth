import { execFileSync } from "node:child_process";
import { expect, test, type TestInfo } from "@playwright/test";

// Runs against the production server (`pnpm build && pnpm start` on port 3100, started by the viewport
// projects' webServer). Viewport size is irrelevant, so it runs once, on desktop-1440.
const onlyOnce = (testInfo: TestInfo) =>
  test.skip(testInfo.project.name !== "desktop-1440", "production route check runs once");

test("[DSN-009] the production server answers 404 for the dev gallery and old dev routes", async ({
  request,
}, testInfo) => {
  onlyOnce(testInfo);
  for (const path of ["/dev/components", "/dev/rasterize-svg", "/dev/typography", "/dev/scales", "/dev/icons"]) {
    const res = await request.get(path);
    expect(res.status(), path).toBe(404);
    const body = await res.text();
    expect(body, path).not.toContain('id="calibration"');
    expect(body, path).not.toContain("Component gallery");
  }
});

test("[DSN-009] the production build output serves no dev gallery page", async ({}, testInfo) => {
  onlyOnce(testInfo);
  // The script reads .next (built by the webServer above) and exits non-zero on a leak.
  const out = execFileSync("node", ["scripts/check-prod-routes.mjs"], { encoding: "utf8" });
  expect(out).toContain("OK");
});
