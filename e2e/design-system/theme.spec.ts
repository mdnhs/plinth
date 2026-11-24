import { expect, test } from "../support/gallery-test";

const cookieHeader = "plinth-mode=dark; plinth-accent=violet";

/** Pulls the opening <html ...> tag out of a raw server HTML document. */
function htmlTag(body: string): string {
  const match = body.match(/<html\b[^>]*>/i);
  expect(match, "server HTML has an <html> tag").not.toBeNull();
  return match![0];
}

const classTokens = (tag: string) => (tag.match(/\sclass="([^"]*)"/)?.[1] ?? "").split(/\s+/);

test("[DSN-007] server HTML already carries the cookie theme on <html>", async ({ request }) => {
  const res = await request.get("/dev/components", { headers: { cookie: cookieHeader } });
  expect(res.status()).toBe(200);
  const tag = htmlTag(await res.text());
  // The font variable classes share the attribute, so check the "dark" token rather than the whole value.
  expect(classTokens(tag)).toContain("dark");
  expect(tag).toContain('data-accent="violet"');
});

test("[DSN-007] server HTML without cookies uses the default theme", async ({ request }) => {
  const res = await request.get("/dev/components");
  const tag = htmlTag(await res.text());
  expect(classTokens(tag)).not.toContain("dark");
  expect(tag).toContain('data-accent="green"');
});

test("[DSN-007] hostile cookie values are not reflected into the HTML", async ({ request }) => {
  const res = await request.get("/dev/components", {
    headers: { cookie: 'plinth-mode=dark" onload="x; plinth-accent=violet"><b>x' },
  });
  const body = await res.text();
  const tag = htmlTag(body);
  expect(tag).not.toContain("onload");
  expect(classTokens(tag)).not.toContain("dark");
  expect(tag).toContain('data-accent="green"');
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("[DSN-007] the page renders dark and violet from cookies alone", async ({
    page,
    context,
    baseURL,
  }) => {
    await context.addCookies([
      { name: "plinth-mode", value: "dark", url: baseURL! },
      { name: "plinth-accent", value: "violet", url: baseURL! },
    ]);
    await page.goto("/dev/components#scales");
    const html = page.locator("html");
    await expect(html).toHaveClass(/(^|\s)dark(\s|$)/);
    await expect(html).toHaveAttribute("data-accent", "violet");
  });
});

test("[DSN-007] switching theme updates --brand without a reload", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  await page.goto("/dev/components#scales");
  const brand = () =>
    page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue("--brand").trim(),
    );
  const before = await brand();
  // Marker survives only if the document is not reloaded.
  await page.evaluate(() => ((window as unknown as { __noReload: boolean }).__noReload = true));

  await page.getByRole("radio", { name: "violet" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-accent", "violet");
  await expect.poll(brand).not.toBe(before);

  await page.getByRole("radio", { name: "dark" }).click();
  await expect(page.locator("html")).toHaveClass(/(^|\s)dark(\s|$)/);

  expect(
    await page.evaluate(() => (window as unknown as { __noReload?: boolean }).__noReload),
  ).toBe(true);
  const cookies = await page.context().cookies();
  expect(cookies.find((c) => c.name === "plinth-mode")?.value).toBe("dark");
  expect(cookies.find((c) => c.name === "plinth-accent")?.value).toBe("violet");
  expect(errors.filter((e) => /hydrat/i.test(e))).toEqual([]);
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("[DSN-007] transitions and animations collapse to 0s", async ({ page }) => {
    await page.goto("/dev/components#scales");
    const probe = page.locator('[data-probe="motion"]');
    const value = (prop: string) =>
      probe.evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), prop);
    expect(await value("transition-duration")).toBe("0s");
    expect(await value("animation-duration")).toBe("0s");
  });
});

test("[DSN-007] without reduced motion the probe keeps its transition", async ({ page }) => {
  await page.goto("/dev/components#scales");
  const duration = await page
    .locator('[data-probe="motion"]')
    .evaluate((el) => getComputedStyle(el).transitionDuration);
  expect(duration).not.toBe("0s");
});
