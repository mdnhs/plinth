import { isProduction } from "./env";

export type Header = { key: string; value: string };
type Options = { production?: boolean };

/**
 * Content-Security-Policy for every route (SEO-007). It is a static header from next.config `headers()`, because
 * the public pages are prerendered static shells (SET-010) and a per-request nonce would make them dynamic.
 *
 * script-src: 'self' 'unsafe-inline'. Next inlines its RSC flight data as `self.__next_f.push(...)` scripts whose
 * text differs per page and per content, so a build-time header cannot list their hashes, and a nonce needs dynamic
 * rendering. A hash or nonce must NOT be added next to 'unsafe-inline': CSP2+ browsers then ignore 'unsafe-inline'
 * and block those scripts. The constant system-theme script's hash (`systemThemeScriptHash`) is exported for a
 * future hash/nonce policy on dynamic routes. Next's experimental SRI only adds `integrity` to external chunks; it
 * does not cover inline scripts, so it would not remove 'unsafe-inline' and is not enabled.
 * 'unsafe-eval' is development only (React's dev error stacks; Next CSP guide).
 *
 * style-src 'unsafe-inline': React `style` attributes (Motion, Radix positioning) and Next's inline font/CSS
 * injection need it; styles cannot run code.
 *
 * img-src 'https:': the storage public URL (R2) lives in the database and can change at runtime, while this header
 * is fixed at build time. Any https image is allowed until the media phase can pin the configured host.
 * connect-src also allows `https://*.r2.cloudflarestorage.com` (R2's fixed S3 endpoint format; the wildcard also
 * covers regional subdomains) for browser -> R2 presigned PUT uploads. The media phase may narrow both.
 *
 * With 'unsafe-inline' the policy gives no protection against injected inline script on any route (admin
 * included): XSS defence relies on React escaping, the Tiptap allow-list and `jsonLd`. The CSP still limits
 * external script origins, plugins, framing, and base and form targets.
 */
export function contentSecurityPolicy({ production = isProduction }: Options = {}): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${production ? "" : " 'unsafe-eval'"}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self'",
    "connect-src 'self' https://*.r2.cloudflarestorage.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

/** Only features Chrome recognizes: an unknown one (e.g. browsing-topics) logs a console warning on every page. */
const deniedFeatures = [
  "camera",
  "microphone",
  "geolocation",
  "payment",
  "usb",
  "accelerometer",
  "gyroscope",
  "magnetometer",
];

/**
 * Headers sent on every response (SEO-007). HSTS only in production (a dev server speaks plain http), two years,
 * without includeSubDomains or preload: that is an owner decision tied to the custom domain (docs/deployment.md).
 */
export function securityHeaders({ production = isProduction }: Options = {}): Header[] {
  return [
    { key: "Content-Security-Policy", value: contentSecurityPolicy({ production }) },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Permissions-Policy", value: deniedFeatures.map((f) => `${f}=()`).join(", ") },
    ...(production ? [{ key: "Strict-Transport-Security", value: "max-age=63072000" }] : []),
  ];
}

/** SEO-008: admin, API and dev responses are never indexed (robots.txt also disallows them). */
export const noindexHeader: Header = { key: "X-Robots-Tag", value: "noindex, nofollow" };

/** The `headers()` rules of next.config.ts. */
export function nextConfigHeaders(options: Options = {}): { source: string; headers: Header[] }[] {
  return [
    { source: "/:path*", headers: securityHeaders(options) },
    ...["/admin", "/admin/:path*", "/api/:path*", "/dev", "/dev/:path*"].map((source) => ({
      source,
      headers: [noindexHeader],
    })),
  ];
}
