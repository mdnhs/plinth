import { expect, test } from "../support/gallery-test";

test("[DSN-008] icons render at 24px with currentColor stroke and 1.5 width", async ({ page }) => {
  await page.goto("/dev/components#icons");
  const items = page.locator("[data-icon]");
  // The 45 Figma icons (64:919) plus note-01 (the Blog empty state, `56:768`), loading-03 (the Let's Talk sending
  // state, `60:391`) and the undrawn quote-down of the Testimonials sidebar item (OD-231): 48 (DSN-011).
  expect(await items.count()).toBe(48);
  const data = await items.evaluateAll((els) =>
    els.map((el) => {
      const svg = el.querySelector("svg")!;
      const box = svg.getBoundingClientRect();
      const paths = [...svg.querySelectorAll("path,circle,ellipse,rect,line,polyline")];
      return {
        name: el.getAttribute("data-icon"),
        w: box.width,
        h: box.height,
        strokes: paths.map((p) => p.getAttribute("stroke")).filter(Boolean),
        widths: paths.map((p) => p.getAttribute("stroke-width")).filter(Boolean),
      };
    }),
  );
  for (const d of data) {
    expect([d.w, d.h], d.name ?? "").toEqual([24, 24]);
    expect(d.strokes.length, d.name ?? "").toBeGreaterThan(0);
    expect(new Set(d.strokes), d.name ?? "").toEqual(new Set(["currentColor"]));
    expect(new Set(d.widths), d.name ?? "").toEqual(new Set(["1.5"]));
  }
});

test("[DSN-008] stroke follows the text color and sizes 16 and 20 scale", async ({ page }) => {
  await page.goto("/dev/components#icons");
  const color = await page.locator('[data-probe="icon-color"]').evaluate((el) => {
    const path = el.querySelector("svg path")!;
    return [getComputedStyle(el).color, getComputedStyle(path).stroke];
  });
  expect(color[1]).toBe(color[0]);
  for (const [probe, px] of [
    ["icon-16", 16],
    ["icon-20", 20],
  ] as const) {
    const box = await page.locator(`[data-probe="${probe}"] svg`).boundingBox();
    expect([box?.width, box?.height]).toEqual([px, px]);
  }
});
