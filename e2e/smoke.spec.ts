import { expect, test } from "@playwright/test";

test("[ARCH-010] home responds 200 with a main landmark at every viewport", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  await expect(page.locator("main")).toBeAttached();
});
