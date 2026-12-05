import { expect, test, type Page } from "../support/gallery-test";

// EXP-010 (OD-94): SVG logos are rasterised to PNG in the admin browser; the server never sees SVG. This runs the
// real rasterizeSvgToPng in Chromium on the dev-only harness page /dev/rasterize-svg.

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

type Rasterized =
  | { error: string }
  | {
      name: string;
      type: string;
      size: number;
      header: number[];
      width: number;
      height: number;
      opaque: number;
      cornerAlpha: number;
    };

async function rasterize(page: Page, svg: string, name = "logo.svg"): Promise<Rasterized> {
  return page.evaluate(
    async ({ svg, name }) => {
      const rasterizeSvg = window.plinthRasterizeSvg;
      if (!rasterizeSvg) throw new Error("harness not ready");
      let png: File;
      try {
        png = await rasterizeSvg(new File([svg], name, { type: "image/svg+xml" }));
      } catch (error) {
        return { error: (error as { code?: string }).code ?? String(error) };
      }
      const bitmap = await createImageBitmap(png);
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext("2d")!;
      context.drawImage(bitmap, 0, 0);
      const data = context.getImageData(0, 0, bitmap.width, bitmap.height).data;
      let opaque = 0;
      for (let i = 3; i < data.length; i += 4) if (data[i]! > 0) opaque += 1;
      return {
        name: png.name,
        type: png.type,
        size: png.size,
        header: [...new Uint8Array(await png.slice(0, 8).arrayBuffer())],
        width: bitmap.width,
        height: bitmap.height,
        opaque,
        cornerAlpha: data[3]!,
      };
    },
    { svg, name },
  );
}

test.beforeEach(async ({ page }) => {
  await page.goto("/dev/rasterize-svg");
  await expect(page.locator("html[data-rasterize-ready]")).toHaveCount(1);
});

test("[EXP-010] a Figma-style logo becomes a transparent PNG of the expected size", async ({
  page,
}) => {
  const figma = `<svg width="120" height="40" viewBox="0 0 120 40" fill="none" xmlns="http://www.w3.org/2000/svg">
<g clip-path="url(#clip0_1_2)">
<rect x="8" y="8" width="24" height="24" rx="6" fill="url(#paint0_linear_1_2)"/>
<path fill-rule="evenodd" clip-rule="evenodd" d="M44 12H52V28H44V12ZM58 12H74L66 28L58 12Z" fill="#111111"/>
</g>
<defs>
<linearGradient id="paint0_linear_1_2" x1="8" y1="8" x2="32" y2="32" gradientUnits="userSpaceOnUse">
<stop stop-color="#00AA77"/><stop offset="1" stop-color="#0055FF"/>
</linearGradient>
<clipPath id="clip0_1_2"><rect width="120" height="40" fill="white"/></clipPath>
</defs>
</svg>`;
  const result = await rasterize(page, figma, "Acme.svg");
  expect(result).toMatchObject({
    name: "Acme.png",
    type: "image/png",
    width: 1024,
    height: 341,
    cornerAlpha: 0,
  });
  if ("error" in result) throw new Error(result.error);
  expect(result.header).toEqual(PNG_SIGNATURE);
  expect(result.size).toBeGreaterThan(0);
  // Drawn, but not everywhere: the background stays transparent.
  expect(result.opaque).toBeGreaterThan(1000);
  expect(result.opaque).toBeLessThan(1024 * 341);
});

test("[EXP-010] an SVG with only a viewBox keeps its aspect ratio and fills the PNG", async ({
  page,
}) => {
  const result = await rasterize(
    page,
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><rect width="200" height="100" fill="#e11"/></svg>',
  );
  expect(result).toMatchObject({ width: 1024, height: 512, opaque: 1024 * 512 });
});

test("[EXP-010] scripts and event handlers never run and external references are never fetched", async ({
  page,
}) => {
  const probes: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("__probe")) probes.push(request.url());
  });
  const before = await page.evaluate(
    () => document.querySelectorAll("svg, image, foreignObject").length,
  );
  const hostile = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="64" height="64"
  onload="window.parent.__pwned = 'onload'; fetch('/__probe/onload')">
<script>window.__pwned = 'script'; top.__pwned = 'script'; fetch('/__probe/script'); new Image().src = '/__probe/script-img';</script>
<style>@import url("/__probe/import.css"); .bg { fill: url("/__probe/paint.svg#p"); }</style>
<rect width="64" height="64" fill="#0a7" onclick="fetch('/__probe/click')"/>
<rect class="bg" x="4" y="4" width="8" height="8"/>
<image href="/__probe/image.png" width="10" height="10"/>
<image xlink:href="http://127.0.0.1:9/__probe/external.png" width="10" height="10"/>
<use href="/__probe/use.svg#x"/>
<foreignObject width="10" height="10"><img xmlns="http://www.w3.org/1999/xhtml" src="/__probe/fo.png" onerror="fetch('/__probe/fo-error')"/></foreignObject>
<animate attributeName="x" begin="0s" dur="1s" onbegin="fetch('/__probe/animate')"/>
</svg>`;
  const result = await rasterize(page, hostile);
  // Let any stray load or script have its chance before checking.
  await page.waitForTimeout(500);
  expect(probes).toEqual([]);
  expect(await page.evaluate(() => (window as { __pwned?: string }).__pwned)).toBeUndefined();
  // The markup never entered the page DOM.
  expect(
    await page.evaluate(() => document.querySelectorAll("svg, image, foreignObject").length),
  ).toBe(before);
  // The plain drawing still converts (or the browser refuses it as a tainted canvas; never a script run).
  if ("error" in result) expect(result.error).toBe("tainted_canvas");
  else expect(result).toMatchObject({ type: "image/png", width: 1024, height: 1024 });
});

test("[EXP-010] an SVG over 1 MB or with no size is refused with a typed error", async ({
  page,
}) => {
  const big = `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><!-- ${"x".repeat(1024 * 1024)} --></svg>`;
  expect(await rasterize(page, big)).toEqual({ error: "too_large" });
  expect(await rasterize(page, '<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>')).toEqual({
    error: "zero_size",
  });
  expect(await rasterize(page, "<html><body>not svg</body></html>")).toEqual({
    error: "not_an_image",
  });
});
