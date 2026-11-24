import { expect, galleryHydratedAttribute, test } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { calibrationFigma } from "../../src/app/(dev)/dev/components/entries/calibration.figma";

test("[DSN-009] /dev/components returns 200 with a titled section per registered entry", async ({
  page,
  request,
}) => {
  const res = await request.get("/dev/components");
  expect(res.status()).toBe(200);
  await page.goto("/dev/components");
  const links = page.getByRole("navigation", { name: "Gallery entries" }).getByRole("link");
  const ids = (await links.evaluateAll((els) => els.map((a) => a.getAttribute("href")))).map(
    (href) => href!.replace(/^#/, ""),
  );
  expect(ids).toEqual(expect.arrayContaining(["typography", "scales", "icons", "calibration"]));
  for (const id of ids) {
    const section = page.locator(`section#${id}`);
    await expect(section, id).toHaveCount(1);
    // The first h2 is the entry title; entries may contain their own headings (Section Header).
    await expect(section.getByRole("heading", { level: 2 }).first(), id).toBeVisible();
  }
  expect(await page.locator("main section[id]").count()).toBe(ids.length);
});

test("[DSN-009] the gallery marks <html> only after hydration (deterministic readiness for specs)", async ({
  page,
  request,
}) => {
  // The server HTML must not carry the marker, or specs would act before the event handlers exist.
  const html = await (await request.get("/dev/components")).text();
  expect(html).not.toContain(galleryHydratedAttribute);
  await page.goto("/dev/components#dropdown-menu");
  await expect(page.locator("html")).toHaveAttribute(galleryHydratedAttribute, "");
  // Once marked, a key press right away reaches React (the flake this guards against).
  const trigger = page.locator('[data-figma="dropdown-menu-live"] button');
  await trigger.focus();
  await page.keyboard.press("ArrowDown");
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
});

test.describe("[DSN-009] expectMatchesFigma on the calibration fixture", () => {
  const light = { mode: "light", accent: "green" } as const;
  const dark = { mode: "dark", accent: "green" } as const;

  test("the Figma values pass in Light and Dark", async ({ page }) => {
    await page.goto("/dev/components#calibration");
    const button = page.locator('[data-calibration="button"]');
    await expectMatchesFigma(button, calibrationFigma.button, light);
    await expectMatchesFigma(button, calibrationFigma.button, dark);
    await expect(page.locator("html")).toHaveClass(/(^|\s)dark(\s|$)/);
  });

  test("a wrong width fails", async ({ page }) => {
    await page.goto("/dev/components#calibration");
    const button = page.locator('[data-calibration="button"]');
    await expect(
      expectMatchesFigma(button, { ...calibrationFigma.button, width: 120 }, light),
    ).rejects.toThrow(/width/);
  });

  test("a Dark token mismatch fails", async ({ page }) => {
    await page.goto("/dev/components#calibration");
    // The probe keeps the Light primary colour in Dark mode, so Dark token resolution must flag it.
    const probe = page.locator('[data-calibration="button-light-only"]');
    await expectMatchesFigma(probe, calibrationFigma.button, light);
    await expect(expectMatchesFigma(probe, calibrationFigma.button, dark)).rejects.toThrow(
      /background/,
    );
  });
});
