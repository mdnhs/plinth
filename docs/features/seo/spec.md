# SEO infrastructure: spec

Feature code `SEO`. Source: design spec sections 12, 8. Per-page metadata is added by each slice using these helpers.

**Status: in progress** (Phase 2 infrastructure done; the admin SEO screen SEO-020..SEO-039 is a Phase 3 draft; per-page metadata, JSON-LD and the Figma-exact OG images are cases of the page slices that use these helpers)

**Delivered: SEO-001..SEO-008**

- **SEO-001** `buildMetadata({ title, description, path, image?, type? })` returns Next `Metadata` with title template `%s | <site title>`, description fallback to the site description, canonical URL from `NEXT_PUBLIC_SITE_URL`, Open Graph and Twitter card fields.
- **SEO-002** `metadataBase` is `NEXT_PUBLIC_SITE_URL`; canonical URLs never contain a trailing slash duplicate or query string.
- **SEO-003** `/sitemap.xml` lists the home page and static pages now, and has a registry (`registerSitemapSource`) that each slice uses to add its URLs; every URL is absolute.
- **SEO-004** `/robots.txt` allows the public site, disallows `/admin`, `/api` and `/dev`, and points to the sitemap.
- **SEO-005** A default Open Graph image route renders (1200x630, `ImageResponse`) from the site title and description and the active accent; it is cached with the `site-settings` tag. The default image is a placeholder that does not match Figma `2095:9965` and uses ImageResponse's default font, not the Plinth fonts; it becomes Figma-exact in the per-page OG slice (OD-48 in `docs/figma-issues.md`).
- **SEO-006** `jsonLd(...)` helper renders a typed JSON-LD script with `<`, `>` and `&` escaped so content cannot break out of the script tag.
- **SEO-007** Security headers are set in Next config on every response: CSP (default-src self; script-src self and 'unsafe-inline' (plus 'unsafe-eval' in development only), because Next's inline flight scripts on the prerendered static shell cannot be hashed or nonced; no hash or nonce next to 'unsafe-inline'; img-src self, data, blob and `https:`, because the storage public host lives in the database and the header is fixed at build time; connect-src self and `https://*.r2.cloudflarestorage.com` for presigned uploads; object-src none, base-uri self, form-action self, frame-ancestors none). With 'unsafe-inline' the CSP gives no protection against injected inline script on any route (admin included); XSS defence relies on React escaping, the Tiptap allow-list and `jsonLd`; the CSP limits external script origins, plugins, framing, base and form targets. HSTS has no includeSubDomains or preload (owner decision, `docs/deployment.md`), `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security` in production; the system-theme script's sha256 is exported and pinned by a test; a test fetches the headers from the built app and loads `/` in system mode with no CSP violation.
- **SEO-008** Admin and API responses carry `X-Robots-Tag: noindex, nofollow`.

## Admin SEO screen (Phase 3)

Figma: Admin v2 SEO `2088:16351` (1440); no mobile node (ADM-034). Owner questions: OD-69, OD-70, OD-78..OD-81.

- **SEO-020** `/admin/seo` matches `2088:16351` at 1440 (Light, Dark, one non-green accent): header "SEO" / "How your portfolio shows up in Google, and what to fix so more of the right people find it.", actions "Search Console" (outline, arrow-up-right, opens Google Search Console in a new tab) and "Run SEO check" (primary, refresh icon).
- **SEO-021** Stat cards: "SEO score" (`<score> / 100`, hint "<Good|…> · N small fixes left") from the internal check (SEO-024); "Pages in Google", "Search clicks · 28 days", "Avg. position" need Google Search Console data (OD-78): in Phase 3 they show "—" with no hint.
- **SEO-022** "Issues to fix" / "From the last SEO check. Most take a minute or two.": one row per failed rule (severity icon: error red, warning amber), title, one-line detail, one action button linking to where it is fixed; footer "N checks passed · last check <time>". With no issues: footer only (empty copy OD-79).
- **SEO-023** Rules in Phase 3 cover data that exists (OD-79): site title set, meta title ≤ 60, description 120..160, share image set (else default), sitemap on, indexing on. Content slices register more rules (`registerSeoRule`), e.g. project meta description, blog title length, image alt text.
- **SEO-024** "Run SEO check" runs all rules on the server (`POST /api/admin/seo/check`), stores the result (score = passed / total × 100, rounded) and time, and refreshes the cards; the button shows a loading state; 429/500 use ADM-065.
- **SEO-025** "Google preview" card with Desktop/Mobile segmented control: favicon/initials, site name, URL, blue title, description for the homepage, and two meters "Title n / 60 · good length" and "Description n / 160 · good length" (bar turns amber past the limit, copy "too long"; below 120 for description "too short"; OD-79).
- **SEO-026** "Pages" card ("Title, description and indexing for every public page. Click a row to edit it."): tabs All / Needs work / Hidden with counts, search "Search pages…", table PAGE (title + mono URL), META TITLE (n / 60 meter), DESCRIPTION (n / 160 meter or "Missing"), STATUS badge (Good, No description, Title too long, Hidden from Google), IN GOOGLE switch, edit button; footer "Showing n of N pages · Load more" and "New pages are added here automatically when you publish.". Phase 3 lists only the public routes that exist (Home); slices register theirs. Row edit and per-page indexing: OD-80.
- **SEO-027** "Defaults" card ("Used on any page that doesn't set its own title, description or image."): "Title template" (must contain `%s`, helper "%s becomes the page title, e.g. “Projects · <title>”."), "Default description" (counter n / 160, helper "Keep it between 120 and 160 characters."), "Social share image" row ("LinkedIn, X and Slack · 1200 × 630", Replace) and "Save defaults". Shared fields with Settings › SEO & sharing: OD-69. Saving revalidates `site-settings` (SEO-001 uses the template).
- **SEO-028** "Technical" card ("Handled for you. Change these only if you know you need to."): switches "Auto-generate sitemap.xml" (detail "N URLs · updated <time> · <host>/sitemap.xml"), "Let search engines index the site" (off adds `noindex` to every public page and `Disallow: /` in robots.txt), "Structured data (Person schema)", "Canonical URLs"; each saves immediately like SEC-020. Effects and safety of each switch: OD-81. "Google Search Console" row ("Connected" in Figma): OD-78, Phase 3 shows it not connected.
- **SEO-029** Turning indexing off asks for confirmation (Dialog, destructive pattern) because it removes the site from search; copy OD-60.
- **SEO-030** All `/api/admin/seo/*` routes require the owner (401), mutations are origin-checked; settings changes revalidate `site-settings` before responding, so `/robots.txt`, `/sitemap.xml` and page metadata change on the next request (e2e: switch indexing off, read robots.txt).
- **SEO-031** Loading skeletons per card; read failures render the card with Retry; a11y: table headers are `th` with scope, switches named per page, meters have text equivalents; axe clean in Light and Dark.

### Data model and API additions (for the plan writer)

- `site_settings` new columns: `title_template text not null default '%s · <title>'` (seed), `seo_sitemap boolean default true`, `seo_indexing boolean default true`, `seo_structured_data boolean default true`, `seo_canonical boolean default true` (OD-81), `seo_last_check jsonb null` (`{ at, score, passed, failed: [{ rule, severity, title, detail, href }] }`).
- `registerSeoRule({ id, severity, run })` and the page registry (reuse `registerSitemapSource` entries with title/description lengths) in `src/features/seo`.
- `POST /api/admin/seo/check` (owner, rate limited), settings fields through `PATCH /api/admin/settings`.
- `buildMetadata`, robots and sitemap read the new switches; `jsonLd` Person output gated by `seo_structured_data`.
