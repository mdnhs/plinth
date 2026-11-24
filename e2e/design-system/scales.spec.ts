import { expect, test } from "../support/gallery-test";

const style = (page: import("@playwright/test").Page, probe: string, prop: string) =>
  page
    .locator(`[data-probe="${probe}"]`)
    .evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), prop);

test("[DSN-006] spacing, radius and shadows compute to Figma values", async ({ page }) => {
  await page.goto("/dev/components#scales");
  expect(await style(page, "space-4", "padding-top")).toBe("16px");
  expect(await style(page, "space-20", "padding-left")).toBe("80px");
  const radii: Record<string, string> = {
    "rounded-xs": "4px",
    "rounded-md": "8px",
    "rounded-lg": "10px",
    "rounded-2xl": "16px",
    "rounded-3xl": "28px",
    "rounded-full": "9999px",
  };
  for (const [probe, v] of Object.entries(radii)) {
    expect(await style(page, probe, "border-top-left-radius")).toBe(v);
  }
  const shadows: Record<string, string> = {
    "shadow-xs": "rgba(0, 0, 0, 0.08) 0px 1px 2px 0px",
    "shadow-sm": "rgba(0, 0, 0, 0.05) 0px 8px 24px -8px",
    "shadow-md": "rgba(0, 0, 0, 0.04) 0px 1px 3px 0px, rgba(0, 0, 0, 0.08) 0px 8px 24px -4px",
    "shadow-lg": "rgba(0, 0, 0, 0.16) 0px 24px 48px -12px",
    "shadow-sheet": "rgba(0, 0, 0, 0.18) -8px 0px 40px 0px",
    "shadow-top": "rgba(0, 0, 0, 0.06) 0px -4px 16px 0px",
  };
  for (const [probe, v] of Object.entries(shadows)) {
    // Tailwind prepends empty ring/inset layers; the Figma shadow is the final layer(s).
    expect((await style(page, probe, "box-shadow")).endsWith(v)).toBe(true);
  }
});

test("[DSN-006] ring-focus equals Figma green 0.3 in the default accent; error ring is red", async ({
  page,
}) => {
  await page.goto("/dev/components#scales");
  // Resolve any CSS colour to rgba channels via canvas so color-mix output compares to rgba(34,197,94,0.3).
  const rgba = (css: string) =>
    page.evaluate((c) => {
      const ctx = document.createElement("canvas").getContext("2d")!;
      ctx.fillStyle = "#000";
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = c;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a = 0] = ctx.getImageData(0, 0, 1, 1).data;
      return [r, g, b, +(a / 255).toFixed(1)];
    }, css);
  const ring = await style(page, "ring-focus", "box-shadow");
  expect(ring).toMatch(/ 0px 0px 0px 3px$/);
  const color = ring.replace(/ 0px 0px 0px 3px$/, "");
  expect(await rgba(color)).toEqual(await rgba("rgba(34, 197, 94, 0.3)"));
  for (const probe of ["ring-focus", "ring-focus-error"]) {
    expect(await style(page, probe, "border-top-width")).toBe("1px");
    expect(await style(page, probe, "border-top-style")).toBe("solid");
  }
  // --ring resolved through a probe element so the expectation is not a literal.
  const ringToken = await page.evaluate(() => {
    const el = document.createElement("i");
    el.style.color = "var(--ring)";
    document.body.append(el);
    const c = getComputedStyle(el).color;
    el.remove();
    return c;
  });
  expect(await style(page, "ring-focus", "border-top-color")).toBe(ringToken);
  expect(await style(page, "ring-focus-error", "box-shadow")).toBe(
    "rgba(220, 38, 38, 0.2) 0px 0px 0px 3px",
  );
  expect(await style(page, "ring-focus-error", "border-top-color")).toBe("rgb(220, 38, 38)");
});
