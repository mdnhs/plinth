import { expect, test } from "./support/gallery-test";
import { devOrigin } from "./support/servers";

// The gallery exists only on the dev server (production answers /dev/* with 404, gallery-production.spec).
// This smoke runs in the four viewport projects; the strict and visual layers run once, in the
// `design-system` project at 1440x900, because components are viewport-independent (docs/testing.md).
const gallery = `${devOrigin}/dev/components`;

test("[DSN-009] the gallery renders every entry without errors at this viewport", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  const response = await page.goto(gallery);
  expect(response?.status()).toBe(200);
  const links = page.getByRole("navigation", { name: "Gallery entries" }).getByRole("link");
  const entries = await links.evaluateAll((els) =>
    els.map((a) => ({ id: a.getAttribute("href")!.slice(1), title: a.textContent! })),
  );
  expect(entries.length).toBeGreaterThan(30);
  await expect(page.locator("main section[id]")).toHaveCount(entries.length);
  for (const { id, title } of entries) {
    const heading = page.locator(`section#${id} h2#${id}-title`);
    await expect(heading, id).toHaveText(title);
    await heading.scrollIntoViewIfNeeded();
    await expect(heading, id).toBeVisible();
  }
  expect(errors).toEqual([]);
});
