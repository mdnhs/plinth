# SEO infrastructure: spec

Feature code `SEO`. Source: design spec sections 12, 8. Per-page metadata is added by each slice using these helpers.

**Status: in progress**

- **SEO-001** `buildMetadata({ title, description, path, image?, type? })` returns Next `Metadata` with title template `%s | <site title>`, description fallback to the site description, canonical URL from `NEXT_PUBLIC_SITE_URL`, Open Graph and Twitter card fields.
- **SEO-002** `metadataBase` is `NEXT_PUBLIC_SITE_URL`; canonical URLs never contain a trailing slash duplicate or query string.
- **SEO-003** `/sitemap.xml` lists the home page and static pages now, and has a registry (`registerSitemapSource`) that each slice uses to add its URLs; every URL is absolute.
- **SEO-004** `/robots.txt` allows the public site, disallows `/admin`, `/api` and `/dev`, and points to the sitemap.
- **SEO-005** A default Open Graph image route renders (1200x630, `ImageResponse`) from the site title and description and the active accent; it is cached with the `site-settings` tag. The default image is a placeholder that does not match Figma `2095:9965` and uses ImageResponse's default font, not the Plinth fonts; it becomes Figma-exact in the per-page OG slice (OD-48 in `docs/figma-issues.md`).
- **SEO-006** `jsonLd(...)` helper renders a typed JSON-LD script with `<`, `>` and `&` escaped so content cannot break out of the script tag.
- **SEO-007** Security headers are set in Next config on every response: CSP (default-src self; script-src self and 'unsafe-inline' (plus 'unsafe-eval' in development only), because Next's inline flight scripts on the prerendered static shell cannot be hashed or nonced; no hash or nonce next to 'unsafe-inline'; img-src self, data, blob and `https:`, because the storage public host lives in the database and the header is fixed at build time; connect-src self and `https://*.r2.cloudflarestorage.com` for presigned uploads; object-src none, base-uri self, form-action self, frame-ancestors none). With 'unsafe-inline' the CSP gives no protection against injected inline script on any route (admin included); XSS defence relies on React escaping, the Tiptap allow-list and `jsonLd`; the CSP limits external script origins, plugins, framing, base and form targets. HSTS has no includeSubDomains or preload (owner decision, `docs/deployment.md`), `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security` in production; the system-theme script's sha256 is exported and pinned by a test; a test fetches the headers from the built app and loads `/` in system mode with no CSP violation.
- **SEO-008** Admin and API responses carry `X-Robots-Tag: noindex, nofollow`.
