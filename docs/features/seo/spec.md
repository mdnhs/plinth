# SEO infrastructure: spec

Feature code `SEO`. Source: design spec sections 12, 8. Per-page metadata is added by each slice using these helpers.

**Status: in progress**

- **SEO-001** `buildMetadata({ title, description, path, image?, type? })` returns Next `Metadata` with title template `%s | <site title>`, description fallback to the site description, canonical URL from `NEXT_PUBLIC_SITE_URL`, Open Graph and Twitter card fields.
- **SEO-002** `metadataBase` is `NEXT_PUBLIC_SITE_URL`; canonical URLs never contain a trailing slash duplicate or query string.
- **SEO-003** `/sitemap.xml` lists the home page and static pages now, and has a registry (`registerSitemapSource`) that each slice uses to add its URLs; every URL is absolute.
- **SEO-004** `/robots.txt` allows the public site, disallows `/admin`, `/api` and `/dev`, and points to the sitemap.
- **SEO-005** A default Open Graph image route renders (1200x630, `ImageResponse`) from the site title and description and the active accent; it is cached with the `site-settings` tag.
- **SEO-006** `jsonLd(...)` helper renders a typed JSON-LD script with `<`, `>` and `&` escaped so content cannot break out of the script tag.
- **SEO-007** Security headers are set in Next config: CSP (default-src self; img-src self data blob and the configured storage public host is allowed through a documented dynamic rule), `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security` in production; a test fetches the headers.
- **SEO-008** Admin and API responses carry `X-Robots-Tag: noindex, nofollow`.
