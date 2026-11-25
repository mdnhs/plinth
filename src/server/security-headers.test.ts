import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { systemThemeScript, systemThemeScriptHash } from "@/shared/ui/theme-script";
import {
  contentSecurityPolicy,
  nextConfigHeaders,
  noindexHeader,
  securityHeaders,
} from "./security-headers";

function directives(csp: string): Map<string, string[]> {
  return new Map(
    csp
      .split(";")
      .map((d) => d.trim())
      .filter(Boolean)
      .map((d) => {
        const [name, ...values] = d.split(/\s+/);
        return [name!, values];
      }),
  );
}

const header = (list: { key: string; value: string }[], key: string) =>
  list.find((h) => h.key.toLowerCase() === key.toLowerCase())?.value;

describe("security headers", () => {
  it("[SEO-007] CSP: self by default, no plugins, no framing, fixed base and form targets", () => {
    const d = directives(contentSecurityPolicy({ production: true }));
    expect(d.get("default-src")).toEqual(["'self'"]);
    // Browser -> R2 presigned PUT uploads (the media phase may narrow it to the account host).
    expect(d.get("connect-src")).toEqual(["'self'", "https://*.r2.cloudflarestorage.com"]);
    expect(d.get("font-src")).toEqual(["'self'"]);
    expect(d.get("object-src")).toEqual(["'none'"]);
    expect(d.get("base-uri")).toEqual(["'self'"]);
    expect(d.get("form-action")).toEqual(["'self'"]);
    expect(d.get("frame-ancestors")).toEqual(["'none'"]);
    expect(d.get("style-src")).toEqual(["'self'", "'unsafe-inline'"]);
    expect(d.get("img-src")).toEqual(["'self'", "data:", "blob:", "https:"]);
  });

  it("[SEO-007] script-src allows the inline theme script and Next's inline flight scripts on the static shell", () => {
    const prod = directives(contentSecurityPolicy({ production: true })).get("script-src")!;
    expect(prod).toEqual(["'self'", "'unsafe-inline'"]);
    // A hash or nonce next to 'unsafe-inline' makes CSP2+ browsers ignore 'unsafe-inline', which would block
    // Next's per-page `self.__next_f.push(...)` scripts (they cannot be hashed in a static header). Never both.
    expect(prod.some((s) => s.startsWith("'sha256-") || s.startsWith("'nonce-"))).toBe(false);
    expect(prod).not.toContain("'unsafe-eval'");
    // React needs eval in development only (Next CSP guide).
    const dev = directives(contentSecurityPolicy({ production: false })).get("script-src")!;
    expect(dev).toEqual(["'self'", "'unsafe-inline'", "'unsafe-eval'"]);
  });

  it("[SEO-007] the theme script hash is the sha256 of the exact script text (ready for a hash-based CSP)", () => {
    const expected = `sha256-${createHash("sha256").update(systemThemeScript, "utf8").digest("base64")}`;
    expect(systemThemeScriptHash).toBe(expected);
  });

  it("[SEO-007] nosniff, referrer policy, permissions policy; HSTS only in production", () => {
    const prod = securityHeaders({ production: true });
    expect(header(prod, "X-Content-Type-Options")).toBe("nosniff");
    expect(header(prod, "Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(header(prod, "X-Frame-Options")).toBe("DENY");
    const permissions = header(prod, "Permissions-Policy")!;
    for (const feature of ["camera", "microphone", "geolocation", "payment", "usb"])
      expect(permissions).toContain(`${feature}=()`);
    expect(header(prod, "Strict-Transport-Security")).toBe("max-age=63072000");
    expect(header(prod, "Content-Security-Policy")).toBe(
      contentSecurityPolicy({ production: true }),
    );
    expect(
      header(securityHeaders({ production: false }), "Strict-Transport-Security"),
    ).toBeUndefined();
  });

  it("[SEO-008] next.config headers: security headers everywhere, noindex on /admin, /api and /dev", () => {
    const rules = nextConfigHeaders({ production: true });
    const all = rules.find((r) => r.source === "/:path*");
    expect(all?.headers).toEqual(securityHeaders({ production: true }));
    expect(noindexHeader).toEqual({ key: "X-Robots-Tag", value: "noindex, nofollow" });
    for (const source of ["/admin", "/admin/:path*", "/api/:path*", "/dev", "/dev/:path*"]) {
      const rule = rules.find((r) => r.source === source);
      expect(rule?.headers, source).toEqual([noindexHeader]);
    }
    // Public pages are not noindexed.
    expect(
      rules.filter((r) => r.headers.includes(noindexHeader)).map((r) => r.source),
    ).not.toContain("/:path*");
  });
});
