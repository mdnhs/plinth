import { expect, test, type TestInfo } from "@playwright/test";
import { contentSecurityPolicy } from "../../src/server/security-headers";
import { homeOgImageUrl } from "../support/seo";
import { devOrigin, prodOrigin } from "../support/servers";

// SEO routes and headers on the production server (`pnpm build && pnpm start`, NEXT_PUBLIC_SITE_URL = prodOrigin).
// Viewport size is irrelevant, so it runs once, on desktop-1440. The theme-dependent checks (system-mode CSP, OG
// accent after a save) are in theme.spec.ts, which owns the saved settings.
const onlyOnce = (testInfo: TestInfo) =>
  test.skip(testInfo.project.name !== "desktop-1440", "production SEO checks run once");

test.beforeEach(({}, testInfo) => onlyOnce(testInfo));

test("[SEO-007] the home page carries the CSP and security headers, HSTS in production", async ({
  request,
}) => {
  const res = await request.get("/");
  expect(res.status()).toBe(200);
  const h = res.headers();
  expect(h["content-security-policy"]).toBe(contentSecurityPolicy({ production: true }));
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["permissions-policy"]).toContain("camera=()");
  expect(h["permissions-policy"]).toContain("geolocation=()");
  expect(h["strict-transport-security"]).toBe("max-age=63072000; includeSubDomains");
  // Public pages stay indexable.
  expect(h["x-robots-tag"]).toBeUndefined();
});

test("[SEO-007] the dev server sends the development CSP (eval for React dev tools), no HSTS", async ({
  request,
}) => {
  const res = await request.get(`${devOrigin}/dev/components`);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-security-policy"]).toBe(
    contentSecurityPolicy({ production: false }),
  );
  expect(res.headers()["strict-transport-security"]).toBeUndefined();
});

test("[SEO-008] admin and API responses carry X-Robots-Tag noindex, nofollow", async ({
  request,
}) => {
  for (const path of [
    "/admin",
    "/admin/x",
    "/api/health",
    "/api/settings/public",
    "/api/admin/me",
  ]) {
    const res = await request.get(path, { maxRedirects: 0 });
    expect(res.headers()["x-robots-tag"], path).toBe("noindex, nofollow");
    expect(res.headers()["content-security-policy"], path).toBeDefined();
  }
});

test("[SEO-004] robots.txt allows the site, disallows admin, api and dev, and links the sitemap", async ({
  request,
}) => {
  const res = await request.get("/robots.txt");
  expect(res.status()).toBe(200);
  const body = await res.text();
  expect(body).toContain("User-Agent: *");
  expect(body).toContain("Allow: /");
  for (const path of ["/admin", "/api", "/dev"]) expect(body).toContain(`Disallow: ${path}\n`);
  expect(body).toContain(`Sitemap: ${prodOrigin}/sitemap.xml`);
});

test("[SEO-003] sitemap.xml lists the home page as an absolute URL", async ({ request }) => {
  const res = await request.get("/sitemap.xml");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("xml");
  const locs = [...(await res.text()).matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);
  expect(locs).toContain(prodOrigin);
  for (const loc of locs) expect(loc).toMatch(/^https?:\/\//);
});

test("[SEO-005] the default Open Graph image is a 1200x630 PNG", async ({ request }) => {
  const url = await homeOgImageUrl(request);
  expect(url.startsWith(`${prodOrigin}/opengraph-image`)).toBe(true);
  const res = await request.get(url);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("image/png");
  const bytes = await res.body();
  expect(bytes.subarray(1, 4).toString("ascii")).toBe("PNG");
  expect(bytes.readUInt32BE(16)).toBe(1200);
  expect(bytes.readUInt32BE(20)).toBe(630);
});

test("[SEO-001] the home page renders title, description, canonical, Open Graph and Twitter tags", async ({
  request,
}) => {
  const html = await (await request.get("/")).text();
  const head = html.slice(0, html.indexOf("</head>"));
  expect(head).toMatch(/<title>[^<]+<\/title>/);
  expect(head).toContain(`<link rel="canonical" href="${prodOrigin}"/>`);
  expect(head).toContain(`<meta property="og:url" content="${prodOrigin}"/>`);
  expect(head).toContain('<meta property="og:type" content="website"/>');
  expect(head).toContain('<meta name="twitter:card" content="summary_large_image"/>');
  // No explicit image on the home page: the default OG image route is linked, absolute through metadataBase.
  expect(head).toMatch(
    new RegExp(`<meta property="og:image" content="${prodOrigin}/opengraph-image[^"]*"/>`),
  );
  expect(head).toContain('<meta property="og:image:width" content="1200"/>');
});

test("[SEO-002] canonical has no query string even when the page is requested with one", async ({
  request,
}) => {
  const html = await (await request.get("/?utm_source=x&page=2")).text();
  expect(html).toContain(`<link rel="canonical" href="${prodOrigin}"/>`);
  expect(html).not.toMatch(/rel="canonical" href="[^"]*\?/);
});
