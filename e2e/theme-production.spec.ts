import { expect, test, type TestInfo } from "@playwright/test";

// Runs against the production server (`pnpm build && pnpm start` on port 3100, started by the viewport
// projects' webServer), because the dynamic root layout (`instant = false`) only differs from dev in a
// production build. Viewport size is irrelevant for raw server HTML, so it runs once: every project
// other than desktop-1440 skips it.
const onlyOnce = (testInfo: TestInfo) =>
  test.skip(
    testInfo.project.name !== "desktop-1440",
    "server HTML check runs once, on desktop-1440",
  );

async function htmlTag(request: import("@playwright/test").APIRequestContext, cookie?: string) {
  const res = await request.get("/", { headers: cookie ? { cookie } : {} });
  expect(res.status()).toBe(200);
  const body = await res.text();
  const tag = body.match(/<html\b[^>]*>/i)?.[0];
  expect(tag, "server HTML has an <html> tag").toBeDefined();
  return { body, tag: tag! };
}

const darkToken = /\sclass="(?:[^"]*\s)?dark(?:\s[^"]*)?"/;

test("[DSN-007] production server HTML carries the cookie theme on <html>", async ({
  request,
}, testInfo) => {
  onlyOnce(testInfo);
  const { tag } = await htmlTag(request, "plinth-mode=dark; plinth-accent=violet");
  expect(tag).toMatch(darkToken);
  expect(tag).toContain('data-accent="violet"');
});

test("[DSN-007] production server HTML without cookies uses the default theme", async ({
  request,
}, testInfo) => {
  onlyOnce(testInfo);
  const { tag } = await htmlTag(request);
  expect(tag).not.toMatch(darkToken);
  expect(tag).toContain('data-accent="green"');
});

test("[DSN-007] production server HTML ignores a hostile theme cookie", async ({
  request,
}, testInfo) => {
  onlyOnce(testInfo);
  const { body, tag } = await htmlTag(
    request,
    'plinth-mode=dark" onload="x; plinth-accent=violet" onload="x',
  );
  expect(tag).not.toMatch(darkToken);
  expect(tag).toContain('data-accent="green"');
  expect(body).not.toContain('onload="x');
});
