# Architecture notes

Decisions that shape the whole app. Add a section when a choice affects more than one feature.

## Theme on the server

**Three root layouts (route groups).** There is no `src/app/layout.tsx`. The app has three root layouts, each with its
own `<html>`/`<body>` (fonts, `globals.css`, metadata and viewport come from `src/app/_root/document.ts`):

- `src/app/(site)/layout.tsx`, the public site (`/` and every later public page). Theme: `getPublicTheme()`.
- `src/app/(dev)/layout.tsx`, the dev-only routes (`/dev/...`, the component gallery). Theme: `getRequestTheme()`.
- `src/app/(admin)/layout.tsx`, the owner's admin (`/admin/...`). Theme: `getAdminTheme()`.

Navigating between groups is a full page load (Next route-group caveat), which is fine: public, dev and admin never
link to each other in-app. Unmatched URLs (and the proxy's `/_dev-route-disabled`, `/_experience-not-found`,
`/_projects-not-found` and `/_pages-not-found` rewrites) render `src/app/global-not-found.tsx` (`experimental.globalNotFound` in
`next.config.ts`, PGS-070) with a real HTTP 404: a full document of its own (Next renders no layout for it), with the
public theme from the cached settings, the `#top` target, the navbar row, the 404 row (`NotFoundView`, copy from
`getNotFoundCopy()`) and the site footer. It reads only tagged cached queries, so it is prerendered (`/_not-found` is
`○`, checked by `scripts/check-prod-routes.mjs`). A proxy rewrite cannot carry a status; rewriting to an unmatched path
is what yields the 404. `notFound()` inside a site page renders `src/app/(site)/not-found.tsx` (the same content in the
site layout), a real 404 only before the shell streams.

**Site footer (PGS-060).** `SiteFooter` (`src/features/pages`, a server component reading the cached `getFooter()`)
is rendered once by the `(site)` layout after the page content, and by the global 404; no page renders its own, and
the Experience and Projects pages no longer draw a divider above it (the footer brings its hatch divider). The footer
menu comes from `getRenderedSections()` (the sections presence registry, the same list as the home navbar), so the
layout and the global 404 import every presence-registering barrel for its side effects (`experience`, `projects`,
`education`, `tech-stack`). Back to top is a plain `<a href="#top">` to the focusable first element of `body`.

**About, Privacy and Terms (PGS-072, PGS-080, PGS-090, PGS-113).** `src/app/(site)/{about,privacy,terms}/page.tsx` are
prerendered (`○`): they read only `getPublicPage(key)` (tags `pages`, `site-settings`) and the cached profile, layout,
settings and section reads; About composes `ExperienceSection`, `EducationSection` and `TechStackSection` from their
barrels (the `pages` feature imports no content feature) in drawn order, each only while its About switch is on and
`getRenderedSections()` lists it. A `notFound()` gives a real 404 only before the shell streams (as for `/experience`),
and a hide must turn a cached 200 page into a 404 on the next request, so the statuses come from
`src/proxy.ts` (`pageRouteDecision` from the narrow entry `src/features/pages/proxy.ts`): one direct read of the
`site_pages` row per request to the three URLs through `lib/visibility.ts` (`isPagePublic`), with the route-status
statement timeout and deadline, a rewrite to `/_pages-not-found` (the global 404, real HTTP 404) while the page is not
public, and fail open to the page (its `notFound()` is the backstop). Measured on the test branch (Task 4 fix round 1):
a build with `site_pages` empty and one with the three pages hidden both succeed with `/about`, `/privacy` and `/terms`
still `○` (Next prerenders the `notFound()` result), and with the proxy failing open (database unreachable at request
time) those prerendered pages answer a real HTTP 404 with the drawn 404 content; with the proxy reading they answer
404 as well. About renders one `ProfilePage` JSON-LD
(`aboutJsonLd`) behind the Structured data switch; the legal pages and the 404 render none.

**Admin 404 (PGS-075).** `src/app/(admin)/admin/(shell)/[...missing]/page.tsx` calls `notFound()`, rendered by the
shell's `not-found.tsx` (the Empty State inside the shell; breadcrumb "Admin / Not found"). The admin page route table
(`ADMIN_PAGE_ROUTES` in `src/features/admin-shell/lib/admin-routes.ts`, kept complete by `admin-routes.test.ts`)
tells admin pages from unknown admin paths. A signed-out visitor is redirected to sign-in first (ADM-004). **Known
gap:** the signed-in admin 404 answers HTTP 200. The shell layout and its `loading.tsx` stream before the page's
`notFound()` runs, and the proxy cannot attach a status to a rewrite (`NextResponse.rewrite(url, { status: 404 })` was
tried on Next 16.4.6 and still answered 200); a rewrite to an unmatched path would render the public 404 instead of
the shell. Dropping `[...missing]/loading.tsx` was tried too (Pages Task 4): still 200, because the shell layout itself
streams first, so the boundary stays. Admin responses carry `X-Robots-Tag: noindex` (SEO-007), so the page is never
indexed.

**Public theme (SET-009, SET-010).** `getPublicTheme()` (`src/server/theme.ts`) maps the owner's saved settings
(`getSiteSettings()`, `'use cache'`, tag `site-settings`, `cacheLife("max")`) to `{ mode, accent }`. It reads no
cookies or headers, so `/` is prerendered with a static shell (`○` in `next build`) that already carries
`class="dark"` (or none) and `data-accent` on `<html>`: no-JS visitors, crawlers and screenshots see the theme.
A settings save goes through `commitAndRevalidate` (`revalidateTag("site-settings", { expire: 0 })`), so the next
request re-renders the shell with the new theme (read-your-writes, proven on `next start` by
`e2e/platform/theme.spec.ts`).

- `system` mode: the server renders no `dark` class, and `<head>` gets `SystemThemeScript`
  (`src/shared/ui/theme-script.tsx`, a server component that renders one inline script). The script runs while
  `<head>` is parsed, before `<body>` exists, adds `dark` from `prefers-color-scheme` and follows later OS changes.
  Because it changes `<html class>` before hydration, the layout sets `suppressHydrationWarning` on `<html>` in
  `system` mode only (it covers that element's own attributes, nothing below). Light and dark ship no script.
- **The build needs the database.** Prerendering `/` reads `site_settings`, so `next build` needs a reachable,
  migrated `DATABASE_URL` (run migrations before the build when deploying). A failed read fails the build on
  purpose: falling back to defaults would bake the wrong theme into a shell cached until the next save.
- Guard: `scripts/check-prod-routes.mjs` (after `pnpm build`) fails when `/` is not prerendered with HTML, or when a
  file under `src/app/(site)` uses `cookies()`, `headers()`, `draftMode()`, `getRequestTheme` or `instant = false`.
  Proven to fire: with a `cookies()` read in the public theme the build itself fails ("uncached or runtime data
  during prerendering"); with `instant = false` added, the route becomes `ƒ` and the check fails.

**Dev theme (DSN-007, SET-011).** `getRequestTheme()` reads the cookies `plinth-mode` (`light|dark`) and `plinth-accent`
(`green|blue|violet|orange|rose`); `parseTheme` matches each value exactly against a fixed allow-list, so raw cookie
text never reaches an attribute; anything else falls back to `light` / `green`. It never reads the saved settings.
The `(dev)` root layout sets `export const instant = false`: attributes on `<html>` cannot be behind `<Suspense>`,
so reading cookies there must block, and without it the build fails ("encountered uncached or runtime data during
prerendering"). That makes only the dev routes request-bound; the public group is a separate root layout and keeps
its static shell. The cookies never affect public routes: the public layout does not read them, and the proxy
matcher covers only `/dev` and `/admin`.

**Admin theme and guard (ADM-001..008).** `getAdminTheme()` (`adminThemeFrom`) resolves each field independently:
if `plinth-mode` (`light|dark` allow-list) or `plinth-accent` is present, that cookie overrides only its own field;
otherwise each field falls back to the saved site theme (`getSiteSettings()`, including `system` with
`SystemThemeScript`). The `(admin)` root layout sets `export const instant = false`, `robots: { index: false,
follow: false }`, and mounts `AdminProviders` (`TooltipProvider` + `Toaster`) and `SkipLink` once. `src/proxy.ts`
sets `x-plinth-admin-path` (pathname + search, overwriting any client-supplied value) on `/admin` and `/admin/*`
requests so Server Components can build safe `next` redirects via `requireAdminPage` and `requireSignInPage`
(`safeAdminNext` admits only same-origin `/admin` paths and rejects `/admin/sign-in` loops, schemes, `//`, `\` and
dot segments). Protected layouts and page loaders both call `requireAdminPage` before reading any owner data.

**Rejected:** one root layout reading cookies with `instant = false` (the Phase 1 setup): every route became dynamic
and the public site had no static shell. Prerendering a default theme and fixing it with a cookie-reading script
for every mode: the server HTML would not carry the saved theme (DSN-007).

**Client switching:** `ThemeSwitcher` (`src/shared/ui/theme-switcher.tsx`, dev routes only for now) writes
both cookies (`path=/; max-age=1 year; SameSite=Lax`) and toggles the attributes on
`document.documentElement` in place, so `--brand` and the other tokens change without a reload; the next
server render reads the same cookies.

## Reduced motion

`src/styles/motion.css` sets `transition-duration`, `animation-duration` (and delays) to `0s !important`
under `prefers-reduced-motion: reduce`, inside `@layer base` so it also beats `!important` Tailwind
utilities. A 0s transition fires no `transitionend`; code that waits for it must not hang. 0s animations
still fire `animationend`. Side effects: `animate-spin` spinners become static (use another busy cue, such
as text or `aria-busy`), and inline `style="... !important"` declarations still win over this rule.

## API contract and middleware

Every `/api/*` route is Hono, composed in `createApp()` (`src/server/app.ts`) with middleware from
`src/server/middleware` in this order: `requestId()`, `memoryRateLimit()`, routes, then `notFoundHandler` and
`errorHandler` (via `notFound`/`onError`).

- **Request id (PLT-001):** a valid incoming `x-request-id` (8 to 64 of `[A-Za-z0-9_-]`) is reused, otherwise a UUID is generated. It is set on `c` as `requestId` and on every response, errors included.
- **One error shape (PLT-002):** `{ "error": { "code", "message", "requestId" } }`, built only by `apiError(c, status, code, message, extra?)`. Unknown route is 404 `not_found`; any thrown error is 500 `internal` with no stack or message (the cause is logged with the request id); a 4xx `HTTPException` keeps its status and maps 401, 403, 404, 413 and 429 to `unauthorized`, `forbidden`, `not_found`, `payload_too_large` and `rate_limited`, any other 4xx (e.g. malformed JSON, 400) to `bad_request`, never forwarding the library message.
- **Exception, `/api/auth/*`:** Better Auth's responses keep its own error body `{ code, message }`, because its client parses that shape; only its 429 is re-shaped into `rate_limited` with `retry-after`. `authRoutes` copies the response to add `x-request-id`, so auth responses carry the request id like every other route.
- **Validation (PLT-003):** use `validate(target, zodSchema)` before the handler. Failure is 400 `validation_failed` with `error.issues: [{ path, message }]`. Issues touching secret-looking fields (password, token, code, key, ...) are redacted to `path: ["[redacted]"]`, `message: "Invalid value"`, so neither names nor values are echoed.
- **Coarse rate limit (PLT-004/005):** in-memory, per server instance, 120 requests per 60 s per client key on `/api/*`, `/api/health` exempt; the next request gets 429 `rate_limited` with `retry-after`. Client key is the first `x-forwarded-for` address (platform-set), then `x-real-ip`, then `"unknown"`. This only blunts floods; precise budgets (auth, totp, contact, upload) use the Postgres limiter (PLT-006+).
- **Body size:** routes that accept rich text (today `/api/admin/experience` writes) run Hono `bodyLimit` at 1 MB after `requireOwner`; a larger body (by Content-Length, or counted while it streams) is 413 `payload_too_large` before it is parsed.
- **Types:** `AppEnv` (`Variables: { requestId; owner? }`) is the Hono generic for every app and sub-router; import everything through `src/server/middleware/index.ts`.

## Cache tags and revalidation

- Every tag comes from `cacheTags` / `tagFor` in `src/server/cache/tags.ts`; no tag string is written anywhere else.
- Mutations go through `commitAndRevalidate(tags, work)`: `work` runs once, then each tag (deduplicated) is revalidated.
- API used (Next 16.4 docs): `revalidateTag(tag, { expire: 0 })`. `updateTag` is Server Action only, so it cannot be used in Hono route handlers. The single-argument `revalidateTag` is deprecated, and `profile="max"` serves stale content while refreshing, which breaks read-your-writes. `{ expire: 0 }` expires the entry at once, so the next read waits for fresh data.
- If a tag fails, the remaining tags are still attempted, then `RevalidateFailedError` is thrown. The error handler answers 500 `revalidate_failed` ("saved but refresh failed"): the write stands (for settings the `version` was bumped), so the client reloads before it retries. If `work` throws, nothing is revalidated and the error propagates unchanged.
- Site settings: pages read `getSiteSettings()` (a `'use cache'` entry tagged `site-settings`, `cacheLife("max")`), which a settings write expires at once. The public JSON route `GET /api/settings/public` also sends `Cache-Control: public, s-maxage=60, stale-while-revalidate=300`, so CDN copies may lag a save by up to 60 s plus 300 s stale-while-revalidate; it is eventually consistent by design and pages never depend on it.

## SEO and security headers

- `src/features/seo`: `buildMetadata({ title?, description?, path, image?, type? })` for every public page's `generateMetadata` (cached settings only, so pages keep their static shell), `buildRootMetadata()` for the (site) layout (`metadataBase` from `NEXT_PUBLIC_SITE_URL`, title template `%s | <site title>`), `registerSitemapSource` (a slice registers its URLs from a module `src/app/sitemap.ts` imports; sources must read cached, tagged queries), `jsonLd` / `<JsonLd>` (escapes `<`, `>`, `&`, U+2028/2029). `src/app/sitemap.ts`, `src/app/robots.ts` and `src/app/(site)/opengraph-image.tsx` are thin wrappers. A page that passes no `image` gets the default OG image (served at `/opengraph-image-<hash>` because it sits in the (site) group) (rendered from the cached settings, so a settings save regenerates it); an explicit `image` overrides it.
- Headers: `src/server/security-headers.ts`, used by `next.config.ts` `headers()`. The CSP is a static header because the public pages are prerendered shells (SET-010): no nonce. Ruling: `script-src 'self' 'unsafe-inline'` (plus `'unsafe-eval'` in development). Next inlines per-page RSC flight scripts (`self.__next_f.push`) that no build-time hash list can cover, and adding any hash or nonce next to `'unsafe-inline'` makes CSP2+ browsers ignore `'unsafe-inline'` and block them. Next's experimental SRI covers only external chunks, so it is not enabled. The system-theme script's hash (`systemThemeScriptHash`, pinned by a test) is ready for a hash/nonce policy on dynamic routes (admin) later. `img-src` allows `https:` because the storage host is a database setting, and `connect-src` allows `https://*.r2.cloudflarestorage.com` (R2's fixed endpoint format) for browser presigned PUT uploads; the media phase may narrow both once the storage host is known. Consequence of `'unsafe-inline'`: the CSP gives no protection against injected inline script on any route (admin included); XSS defence relies on React escaping, the Tiptap allow-list and `jsonLd`; the CSP limits external script origins, plugins, framing, base and form targets. HSTS is two years without `includeSubDomains`/`preload` (owner decision, `docs/deployment.md`). `/admin`, `/api` and `/dev` also get `X-Robots-Tag: noindex, nofollow`.

## Phase 2 platform map

The state at the end of Phase 2 (server side only; the admin screens come in Phase 3).

**Routes (`createApp`, `src/server/app.ts`).**

| Route | Access | Feature |
|---|---|---|
| `GET /api/health` | public, not rate limited | platform (`{ status, db }`, 503 when the database is down) |
| `/api/auth/*` | Better Auth (sign-up disabled) | `src/features/auth` |
| `GET /api/settings/public` | public, CDN-cached 60 s + 300 s SWR | `src/features/site-settings` |
| `GET /api/admin/me` | owner | auth |
| `GET`/`PATCH /api/admin/settings`, `GET /api/admin/settings/secrets`, `PUT`/`DELETE /api/admin/settings/secrets/:key` | owner | site-settings |
| `POST /api/admin/storage/test`, `POST /api/admin/storage/presign`, `GET /api/admin/storage/cors-rule` | owner | `src/features/storage` |

Every `/api/admin/*` router takes `requireOwner` (401 `unauthorized` without a session); a route-table test fails
when one does not (AUTH-007). Mutating admin requests (any method but GET, HEAD, OPTIONS) without an `Origin` or from
a foreign one are rejected by `requireOwner` itself with 403 `forbidden`: it asks Better Auth's `isTrustedOrigin`,
which trusts exactly the origins of `BETTER_AUTH_URL` and `NEXT_PUBLIC_SITE_URL` (AUTH-009). Better Auth's own
origin check covers only `/api/auth/*`.

**Database (`src/server/db`).** One pooled `pg` client per process (`getDb()`, `max: 10`, attached to Vercel with
`attachDatabasePool`; `DATABASE_URL` is the Neon `-pooler` URL). Tables: `site_settings` (one row, `id = 1` by
constraint, optimistic `version`), `secret`, `rate_limit` and the Better Auth tables `user`, `session`, `account`,
`verification`, `two_factor`. Migrations `0000`..`0003` are listed in `docs/deployment.md` ("Database migrations").

**Auth (`src/features/auth`).** Better Auth with the Drizzle adapter, email and password plus the `twoFactor`
plugin (TOTP and 10 backup codes; a password-only sign-in never creates a session). Session cookie `httpOnly`,
`sameSite=lax`, `secure` in production; 30 days, extended every 24 hours. The single owner is created and reset
only by the terminal scripts (`pnpm owner:create` / `owner:reset`, `docs/deployment.md`).

**Settings and theme (`src/features/site-settings`, `src/server/theme.ts`).** `getSiteSettings()` is the cached,
tagged read (defaults when the row is missing); `updateSiteSettings` validates with Zod, checks `version` (409
`version_conflict`) and saves through `commitAndRevalidate([cacheTags.siteSettings], ...)`. The public theme is
rendered on the server ("Theme on the server" above).

**Secrets at rest (`src/server/crypto/secrets.ts`, `src/server/secrets-store.ts`).** AES-256-GCM, key from HKDF over
`BETTER_AUTH_SECRET` with a per-record salt, random IV, the secret's key name bound as additional data. Decrypt
results: the value, `null` (not configured) or `reenter_required` (tampered, moved or wrong secret; never garbage).
Write-only through the API (`readSecret` / `saveSecret` are server-only).

**Rate limits.** Two layers: the in-memory coarse limiter on all `/api/*` (above) and the Postgres limiter
`rateLimit(name, key, budget)` (`src/server/rate-limit/postgres.ts`; one atomic upsert per call, so two parallel
calls never share the last slot; expired windows are deleted by a cleanup that runs at most once a minute per
process). Named budgets live in `src/server/rate-limit/budgets.ts`; Better Auth's limiter stores its counters
through the same function. Budgets and the client-key assumption: `docs/deployment.md` ("Rate limits").

**Cache tags.** The registry (`cacheTags`) holds `site-settings` (used by `getSiteSettings`, the public layout's
theme, `buildMetadata`, the default OG image and the sitemap's static entries), `homepage-layout`, `profile` and
`experience`. Slices add their tags to the registry and revalidate through `commitAndRevalidate` (see "Cache tags and
revalidation").

**Storage (`src/features/storage`).** `StorageDriver` with an R2 implementation (AWS SDK v3, 5 s connect and 10 s
request timeouts, 2 attempts) built by `getStorage()` from the settings fields plus the decrypted
`storage.r2.secretAccessKey`; anything missing gives `StorageNotConfiguredError`, answered as 409
`storage_not_configured`. Presigned PUTs sign `Content-Type` and the exact `Content-Length`; keys are server
generated (`uploads/<yyyy>/<uuid>.<ext>`). Tests use the in-memory fake driver.

## Phase 3 admin shell map

**Route groups & proxy guard.** `src/app/(admin)/admin/(auth)/{sign-in,sign-in/code}` handle two-step sign-in (redirecting away when an authenticated owner session exists), while `src/app/(admin)/admin/(shell)/` mounts the authenticated chrome (`AdminShellSidebar` + `AdminShellTopbar` at `lg+`, `AdminShellMobileHeader` + `AdminShellMobileTabBar` below `lg`, `OfflineBanner`, `LeaveDialog`, `(shell)/loading.tsx` skeleton rows, `(shell)/error.tsx` retry empty state). `src/proxy.ts` enforces session + TOTP redirects before streaming (`307` -> `/admin/sign-in?next=...`) and overwrites `x-plinth-admin-path`; `requireAdminPage()` repeats the check in layouts/pages as defense in depth. The `(shell)` layout exports `instant = false` (the owner check is an uncached read of the request, so there is no static shell) and every page folder has its own `loading.tsx` (an ancestor boundary does not cover sibling navigations); registries that catch contributor errors call `unstable_rethrow` first, so a runtime-prefetch abort ("`use cache` called after prerender ended") is left to React instead of logged (ADM-009, ADM-016).

**Feature entry points (rule).** A feature exposes two entry points and nothing else is importable from outside it (`eslint.config.mjs`, boundaries rule `fileInternalPath: "(index|client).(ts|tsx)"`; `tests/lint/boundaries.test.ts`): `index.ts` for server components, routes and pure helpers, and `client.ts(x)` for what client components need. A `client.ts(x)` that only re-exports client components carries no `"use client"` of its own (each component file has its directive and `// client:` reason): a `"use client"` barrel turns every export into one client reference, so a page importing one component pulled in all of them (the home page's navbar dragged the profile editor and its cover picker into `/`, whose code tripped the production CSP with an `eval`). The split exists because `index.ts` also re-exports server-only code (`next/headers`, the database): a client component importing it would drag those modules into the browser bundle. Server code may import `client.ts(x)` to render a client component (the home page renders `HomeNavbar` from `@/features/profile/client`). Every `"use client"` module starts with a one-line `// client: <reason>` comment (`tests/lint/client-reason.test.ts`).

**Admin shell & cross-feature imports (`src/features/admin-shell`).** `index.ts` exports server + client helpers; `"use client"` code in other features imports only `@/features/admin-shell/client` (`adminFetch`, `showApiErrorToast`, `useOnline`, `useUnsavedChanges`, `OverviewDashboard`) so Next/ESLint never pull server-only `next/headers` into client bundles (`eslint.config.mjs` permits `(index|client).(ts|tsx)` imports across features).

**Overview & registries (`src/features/admin-shell/server/overview-registry.ts`, `src/features/sections`, `src/features/seo`).**
- `registerOverviewSource({ id, stats?, attention?, activity?, checklist? })` aggregates Overview KPIs via `Promise.allSettled` (isolating failing slices behind per-card Retry rows while showing honest zero states in Phase 3).
- `registerSectionSummary` lets upcoming content slices supply per-section counts/warnings into `/admin/sections` and mobile `/admin/site` (`homepage_layout` table + optimistic 500 ms coalesced `PUT /api/admin/sections`).
- `registerSeoRule` & `evaluateSeoRules` drive `/admin/seo` (`POST /api/admin/seo/check` stores `{ score, passedCount, totalChecks, issues }` + timestamp in `site_settings`, while `titleTemplate`, `metaTitle`, `ogImageKey`, `seoIndexingEnabled`, `seoSitemapEnabled`, `seoCanonicalEnabled` feed `buildMetadata()`, `src/app/robots.ts`, and `src/app/sitemap.ts`).

**Phase 3 API additions (`createApp`, `src/server/app.ts`).**
| Route | Access | Feature |
|---|---|---|
| `GET`/`PUT /api/admin/sections` | owner | `src/features/sections` |
| `GET /api/admin/account`, `POST /api/admin/account/password` | owner | `src/features/auth` |
| `DELETE /api/admin/sessions/:id` | owner (non-current sessions) | `src/features/auth` |
| `GET /api/admin/seo`, `POST /api/admin/seo/check` | owner | `src/features/seo` |

## Phase 4 Profile, Hero & Cover Backgrounds map

**Single-row draft/publish & cache (`src/server/db/schema/profile.ts`, `src/features/profile`).** `profile` stores published columns (`fullName`, `location`, `headline`, `tagline`, `bio`, `avatarKey`, `avatarVariants`, `resumeKey`, `resumeFileName`, `resumeSizeBytes`, `resumeUploadedAt`, `primaryCtaLabel`, `secondaryCtaLabel`, `coverBgKey`, `coverBgConfig`, `showStatusBadge`, `openToWork`, `socialLinks`) plus nullable JSONB `draft` and optimistic integer `version`. `getPublishedProfile()` (`"use cache"`, tagged `profile` + `site-settings`) serves public `/` (`HeroSection`), `AdminShellLayout` identity (`OD-52`), `AdminSignInPage`, Overview (`registerProfileOverview`), and `generateMetadata()` bio fallback (`PRO-044`) while preserving `/` static shell prerendering. `saveProfileDraft` writes `draft` without touching public readers; `publishProfile` promotes draft atomically and revalidates `profile` + `site-settings`.

**Sharp WebP variants & R2 loader (`src/features/profile/server/media.ts`, `src/shared/lib/r2-image-loader.ts`).** After browser -> R2 presigned PUT (`MED-004`, extended for `application/pdf`), `POST /api/admin/profile/media/process` validates magic bytes (`JPEG`/`PNG`/`WebP`/`AVIF`/`PDF`), enforces minimum `400 × 400` px avatar dimensions, writes `128`, `256`, and `512` px WebP variants back to R2, and cleans up rejected files. `r2ImageLoader` selects the smallest pre-built variant `>= width` against runtime `storagePublicBaseUrl` without exposing build-time `remotePatterns`.

**Image pipeline (`src/features/storage/server/image-pipeline.ts`).** `processImageUpload` is the one sharp pipeline: it reads the uploaded object, checks the size, magic bytes and the 40 MP decode limit (`limitInputPixels`), writes WebP variants from a list of specs (`cover` crops or width-bounded `inside` resizes without upscaling; metadata stripped by the re-encode; each render bounded by `.timeout()`), then deletes the original. Any failure deletes what was written and the original. The profile avatar and the experience photo/logo/share image (`src/features/experience/server/media.ts`) are thin wrappers. The server never parses or rasterises SVG: presign rejects `image/svg+xml` for every upload, the experience process input accepts raster upload keys only, and magic bytes refuse SVG markup under a raster key. An SVG company logo (OD-94) is rasterised in the admin browser by `rasterizeSvgToPng` (`src/shared/lib/rasterize-svg.ts`, client-only: SVG at most 1 MB loaded through an `<img>` from a blob URL, never inserted into the DOM, so image-mode rendering runs no script and fetches nothing; only the root `<svg>` tag is rewritten to the target `width`/`height`/`viewBox`; drawn on a transparent canvas, longest side 1024 px, typed errors and a decode timeout), and the resulting PNG is uploaded like any raster logo. A server-side SVG sanitizer and rasteriser existed briefly and was removed after review (unbounded librsvg cost); experience image fields accept only processed variant keys (`processedImageKeySchema`).

**Upload key references (`src/features/storage/server/key-references.ts`).** One registry answers "is this key still stored anywhere": the profile and experience register their checks from their `index.ts`, the site share image is built in. A key is deletable only when every required source (`profile`, `experience`, `site-settings`) is registered and answers no; a missing source or a failing lookup keeps the object. Every delete path (profile media processing, experience media processing, role deletion) asks it; features never import each other's checkers. The API app imports `@/features/experience` so its source is registered.

**Experience (`src/server/db/schema/experience.ts`, `src/features/experience`).** One row per role with published columns, a nullable `draft` JSONB and a per-row `version`; `status` (`draft` | `published`) decides public visibility and `position` the order, guarded by the single-row `experience_order.version`. Old published slugs live in `experience_slug_redirect` (cascade on delete). `getPublishedExperience` / `getPublishedExperienceBySlug` are `"use cache"` reads tagged `experience` + `site-settings` with `cacheLife("days")` (OD-108); publish, move to drafts, delete and reorder revalidate `experience` and `profile` through `commitAndRevalidate` (the cached published profile, `cacheLife("max")`, holds the hero's current company); create, draft save, discard and duplicate change nothing public. Deleting a role deletes its stored objects except keys another role, the profile or settings still store. Importing `@/features/experience` registers its slice hooks (`server/registrations.ts`): sitemap source, SEO rule `experience-gallery-alt`, Sections summary, admin nav count (`registerAdminNavCount` in admin-shell, shown in the sidebar and the mobile Content rows), the hero current-role provider and the admin Overview source (EXP-080, an uncached admin-list read per request). The root layouts of `(site)` and `(admin)`, `src/app/sitemap.ts` and `src/server/app.ts` import it, so the hooks exist wherever they are read. They read through the cached `getPublishedExperience`. Freshness of a cached consumer is not left to tag inheritance between nested caches: experience writes revalidate `profile` explicitly for the hero badge.

**Public Experience pages (`src/features/experience/components/public`, `src/app/(site)/experience`).** `/` and `/experience` are static: they read only `getExperienceTimeline()` (`"use cache"`, tags `experience` + `site-settings`, `cacheLife("days")` because a current role's "(N mos)" depends on today) and the cached layout, profile and settings reads. `/experience/[slug]` is partially static (OD-135): the layout shell is prerendered and the role renders per request (`connection()`) from `getExperienceDetail(slug)`, the same tagged cached read; Next 16 had cached a page first rendered for a slug unknown at build without its data tags, so a publish did not reach it. Cost: one server render per detail view (data from the cache), so "View Details" and "Next" links do not prefetch. Statuses come from `src/proxy.ts` (`experienceRouteDecision`): a direct, uncached database read (one or two indexed queries per experience URL; no HTTP hop, so no CDN-cached answer), failing open to the page if the read throws. A publish revalidates the tag (and the detail route path, a backstop), so the three URLs change without a redeploy; the detail share image renders per request (`connection()`), because a share image answer cached per slug did not follow that revalidation (final review item 7). The home page renders its sections in `homepage_layout` order (only visible sections whose slice has content; the navbar lists exactly those). An old slug answers 308 (`no-store`) from the proxy. Client islands: the card accordion (`ExperienceItem`) and the detail gallery (`DetailGallery` with the 390 carousel and the `Lightbox`); everything else is server-rendered.

**Rich text on public pages.** `RichTextContent` renders stored Tiptap JSON to HTML on the server (no editor code ships: `e2e/platform/rich-text-bundles.spec.ts` checks `/`, `/experience` and a detail page). Variants: `article` (detail page), `card` (component and admin preview) and `timeline` (public timeline cards as the page frames draw them, OD-130).

**R2 images in client components.** A loader function cannot cross from a server component to a client one, so every R2 image goes through `R2Image` (`src/shared/ui/r2-image`, a client wrapper around `next/image`) with a serialisable `widths` list: avatar `128/256/512` (default), gallery photos `480/960/1600` (`GALLERY_PHOTO_WIDTHS`), logos `128/256` (`LOGO_WIDTHS`); the matching server logo variants and the 5 MB logo limit are `LOGO_VARIANTS` / `LOGO_MAX_BYTES` in `src/features/storage/server/media-specs.ts`; `r2LoaderFor(widths)` maps the requested width to the smallest generated `-wN.webp` variant.

**URL state (nuqs).** The admin providers and the public site layout (`UrlStateProvider`, `src/shared/ui/url-state`) mount the nuqs Next adapter. The lightbox keeps the open photo in `?photo=<1..N>`: opening pushes one history entry, browsing replaces it, Back (or closing, which goes back when the lightbox pushed) removes it; an invalid value is ignored. Components that read the URL sit under a `Suspense` boundary so the page's static shell is still prerendered.

**Cover backgrounds (`src/features/cover-backgrounds`).** Vendors all 64 React Bits `TS-TW` components in `src/features/cover-backgrounds/vendor/` (`// @ts-nocheck`, ignored by ESLint/Prettier) behind `next/dynamic(..., { ssr: false })` wrappers (`CoverBackgroundCanvas`) with theme-accent palette mapping, `IntersectionObserver` offscreen pause, `prefers-reduced-motion` static fallback, and `CoverErrorBoundary` WebGL recovery. Note: public `/` bundles zero `zod` code so production CSP (`SEO-007`, no `'unsafe-eval'`) never fires JIT checks on page load.

**Phase 4 API additions (`createApp`, `src/server/app.ts`).**
| Route | Access | Feature |
|---|---|---|
| `GET /api/profile/public` | public (`s-maxage=60`) | `src/features/profile` |
| `GET /api/admin/profile`, `PUT /draft`, `POST /publish`, `POST /discard`, `POST /media/process` | owner | `src/features/profile` |
| `GET /api/experience`, `GET /api/experience/:slug` (old slug: 308; unknown: 404 `no-store`) | public (`s-maxage=60`) | `src/features/experience` |
| Pages `/experience`, `/experience/[slug]` (old slug: 308), `opengraph-image` of both | public, static | `src/app/(site)/experience` |
| `GET|POST /api/admin/experience`, `GET|DELETE /:id`, `PUT /:id/draft`, `POST /:id/publish|discard|unpublish|duplicate`, `PUT /order`, `POST /media/process` | owner, 1 MB body | `src/features/experience` |

## Projects slice map (2026-12-06 plan)

**Content editor kit (`src/features/content-editor`, spec `CED`).** The admin pieces the Experience and Projects editors share, extracted from Experience without changing its DOM: `EditorCard`/`MobileGroupLabel`/`ToggleRow`, `ReadinessList`, `ActionsSheet`, `ChipInput`, `GalleryCard`/`GalleryItem`/`MobileGallery`, `SharingCard`, `VisibilityCard`, the logo row `LogoField` (label, helper, test id and `alt` as props) with its `LogoTile` and `logoVariantKey`, the styled native `SelectField` (Experience Employment type, Projects Type), the upload helpers (`precheckImage`, `uploadImage`: presign, PUT with progress, the feature's own process route) and the controlled gallery queue `useGalleryEditor` (`max`, `maxBytes`). The editor card, actions sheet, gallery, readiness, sharing and visibility pieces take a `slotPrefix` (`experience` | `project`) so data slots stay byte-identical; `LogoField` takes a `testId` (also its data slot) and `SideSheetEditor` a `slot`. `index.ts` is server-safe; `client.tsx` re-exports the client parts. The kit imports only `@/features/admin-shell/client`; Experience and Projects import it through those two entries and never each other.

**Shared public pieces.** `src/shared/ui/gallery` holds the detail gallery (`DetailGallery`: two large and up to four small tiles, "+N VIEW ALL", the 390 carousel), the `Lightbox` (`?photo=` via nuqs) and the pure `galleryTiles` / `parsePhotoParam`; `src/shared/ui/page-row` holds `PageRow` and `HatchRow` (Experience re-exports them); `src/shared/ui/org-logo` holds `OrgLogo`, the public 40/56px organisation logo tile with the initials fallback (OD-95); `src/shared/ui/project-card` is the `ProjectCard` with its client `StackPills` (measures hidden probes and folds what does not fit into "+N", OD-155). `src/shared/lib/use-serial-saves.ts` queues the sortable lists' order saves (a failed save drops the ones behind it).

**Route-status helper (`src/server/db/route-status.ts`).** The proxy's direct database reads for Experience and Projects URLs share `withStatementTimeout` (one transaction with `SET LOCAL statement_timeout`, 1 s) and `withDeadline` (1.5 s overall). Each feature's decision function (`experienceRouteDecision`, `projectRouteDecision`) answers `pass`, `redirect` (308 `no-store`) or `missing` (404), pre-checks the slug shape without a read, and fails open to the page on any error or timeout. `src/proxy.ts` imports the projects decision from the narrow entry `src/features/projects/proxy.ts` (not the barrel, which carries the Hono routes, the sharp pipeline and the hook registrations).

**Share images (`src/server/share-image.ts`).** `fetchShareImage` reads an uploaded 1200x630 share image (timeout, declared and actual size cap, image types only) for the Experience and Projects detail `opengraph-image` routes, which cache it per URL (tagged with the slice and `site-settings`) and fall back to the generated card. It lives in `src/server` so neither feature imports the other. Both detail routes answer 404 for a slug without a public detail page, as the page, and cache a failed read (null) for minutes only, so a slow storage answer once does not pin the generated card for days. They render per request (`connection()`, reads still tag-cached): a route answer cached for a slug, a 404 for a hidden project or the old card, did not follow a later publish's tag or path revalidation (final review item 7, proven by `[PRJ-075]` rename/hide e2e).

**Projects (`src/server/db/schema/project.ts`, `src/features/projects`).** Same draft/publish, version and slug-redirect model as Experience, tag `projects`. Visibility for every public surface (API, pages, proxy, sitemap, SEO rule, hero stat) goes through `lib/visibility.ts` (`listedProjects`, `hasCaseStudy`, `homeProjects`, `nextProject`). `/` and `/projects` are static; the category filter (`?category=`) filters the prerendered list in the browser; `/projects/[slug]` renders per request inside a prerendered shell (OD-135) and adds one `CreativeWork` JSON-LD block. Media cleanup runs after commit and, for publish and delete, after revalidation, only for keys no registered source references. The "22 files in one hour" budget claim (PRJ-012) counts only the dedicated fields: rich text images, re-uploads and Experience or profile uploads spend the same per-owner `upload` and `media-process` buckets.

| Route | Access | Feature |
|---|---|---|
| `GET /api/projects`, `GET /api/projects/:slug` (old slug: 308; unknown, draft, case study off: 404 `no-store`) | public (`s-maxage=60`) | `src/features/projects` |
| Pages `/projects`, `/projects/[slug]`, `opengraph-image` of both | public, static (detail: static shell) | `src/app/(site)/projects` |
| `GET|POST /api/admin/projects`, `GET|DELETE /:id`, `PUT /:id/draft`, `POST /:id/publish|discard|unpublish|duplicate`, `POST /bulk`, `PUT /order`, `POST /media/process` | owner, 1 MB body | `src/features/projects` |

## Education slice map (2026-12-07 plan)

**Side-sheet editor kit (`src/features/content-editor`).** Short-entry features edit in a side panel instead of a page: `SideSheetEditor` (Figma `Sheet / Edit education` `97:3186`) is a labelled modal dialog docked right, 480 wide from `lg`, and below `lg` the same dialog as a full-height bottom sheet with the shared grabber and a `mobileFooter` (the `MobileActionBar`; its bottom edge follows the on-screen keyboard through the visual viewport, OD-172). `useSideSheetClose` routes ×, Esc, the scrim, Cancel and Back through the shared leave dialog when the form is dirty. The open sheet is URL state (`?edit=<id>` / `?edit=new`, nuqs). The kit also holds `LogoField` / `LogoTile` (the Experience logo row, used by Education with its own label and helper; its `testId` doubles as the data slot, which the `education-logo-row` naming fits, so no separate `slot` prop) and `SelectField` (the year selects). Tech stack can reuse the frame.

**Organisation logo (`src/shared/ui/org-logo`).** `OrgLogo` renders a public organisation logo from the `-w128|256` logo variants: the plain 40/56 tiles of Experience (logo fills the bordered tile) and the padded `institution` frames of Education (a `background` frame with the logo inset: 56/40 from 768, 48/35 at 390; `institution-small` 40/28 for a Course or Certificate, OD-162). Without a logo it shows `orgInitials(name)`, the first grapheme (not code point) of up to two words, so non-Latin names give a sensible tile (OD-95, OD-173). Decorative (`alt=""`, the name is printed).

**Education (`src/server/db/schema/education.ts`, `src/features/education`).** No draft, no slug, no detail or list page: Save publishes (OD-158). One tag `education`; every public surface (cached `getVisibleEducation()`, `GET /api/education`, the home section and its navbar link, the JSON-LD, the Sections summary, the nav count, the Overview) goes through `lib/visibility.ts`. The home section (`EducationSection` / `EducationItem`, server components with no client island) reads `getEducationHome()`, a cached read (tags `education`, `site-settings`; daily expiry because the program line depends on the current year) that formats the visible entries with the same `educationListPayload` as the API, so page and API cannot drift (EDU-022), plus the `ItemList` JSON-LD (`educationJsonLd`) rendered through the SEO `JsonLd` helper while the Structured data switch is on. `/` stays static. **No routes:** `/education` and `/education/<anything>` are Next's 404 (OD-166); Education adds no proxy matcher, no route-status read, no `opengraph-image`, no sitemap source and no SEO rule (OD-168).

| Route | Access | Feature |
|---|---|---|
| `GET /api/education` | public (`s-maxage=60`) | `src/features/education` |
| `GET|POST /api/admin/education`, `GET|PUT|DELETE /:id`, `PUT /order`, `POST /media/process` | owner, 64 KB body | `src/features/education` |

## Tech stack slice map (2026-12-08 plan)

**Tech stack (`src/server/db/schema/tech-stack.ts`, `src/features/tech-stack`).** Two tables (`tech_stack_groups`, `technologies` with the cascading group FK) and the single-row `tech_stack_settings` (the display options, the group order version and the settings version). No draft, no slug, no detail or list page: Save publishes (OD-158, OD-179). One tag `tech-stack`; every public surface (the cached `getVisibleTechStack()`, `GET /api/tech-stack`, the home section and its navbar link, the Sections summary, the nav count, the mobile Content row, the missing-logo counts and the Overview stats and attention row) goes through `lib/visibility.ts` (TEC-008); the Overview activity lists saves of hidden technologies too (owner history, admin only, TEC-077). The home section (`TechStackSection` / `TechGroup` / `TechPill`, server components; the About slice reuses them, OD-186) reads `getTechStackHome()`, a cached read (tags `tech-stack`, `site-settings`) that returns the same `techStackPayload` as the API, so page and API cannot drift (TEC-022). Auto-scroll (OD-175) is CSS only: each group's pills render twice in a track animated by the `tech-marquee` keyframes (`src/styles/motion.css`; the duration comes from the inline `--tech-marquee-duration`), the copy `aria-hidden` and `inert`, paused on hover and focus within, and under `prefers-reduced-motion` the copy is `display: none` and the first list wraps as the static row. The monogram tiles use the Mono/Micro and Mono/Nano text styles (`text-mono-micro` 9px, `text-mono-nano` 7px, read from `2019:2429` and `2019:2479`). No JSON-LD (OD-184). `/` stays static (`scripts/check-prod-routes.mjs`). **No routes:** `/stack` and `/stack/<anything>` are Next's 404; Tech stack adds no proxy matcher, no route-status read, no `opengraph-image`, no sitemap source and no SEO rule (OD-184).

**Grid reorder mode (`src/shared/lib/use-reorder-list.ts`).** `useReorderList({ orientation: "grid" })` (default `vertical`, unchanged for the other slices) reorders a wrapping grid: the keyboard moves the focused item one place in reading order with Alt+←/→/↑/↓ (plain arrows and Enter keep their button meaning, so a tile stays a button), the pointer drop index is the nearest item centre in two dimensions, and a touch press lifts after the long press as the vertical mode. The admin tile grid of each group uses it; the group cards use the vertical mode on their header handle.

| Route | Access | Feature |
|---|---|---|
| `GET /api/tech-stack` | public (`s-maxage=60`) | `src/features/tech-stack` |
| `GET /api/admin/tech-stack`, `POST /groups`, `PUT /groups/order`, `PUT|DELETE /groups/:id`, `PUT /groups/:id/order`, `POST /technologies`, `GET|PUT|DELETE /technologies/:id`, `PUT /settings`, `POST /media/process` | owner, 64 KB body | `src/features/tech-stack` |

## Pages slice map (2026-12-08 plan)

**Pages (`src/server/db/schema/pages.ts`, `src/features/pages`).** Two tables: `site_pages` (fixed keys `about`, `privacy`, `terms`, `not_found`; a version per key) and the single-row `site_footer` (`id = 1`). A missing table or row reads as the defaults (OD-208). No draft: Save publishes (OD-210). One cache tag `pages`; every write that can change public content goes through `commitAndRevalidate([cacheTags.pages], …)` (a hidden page that stays hidden revalidates nothing), body image cleanup after the commit and the revalidation (PGS-007). One visibility module (`lib/visibility.ts`, `isPagePublic`) serves every consumer: the cached reads, the public API, the proxy decision, the footer legal links, the sitemap, the SEO Pages card rows, the SEO rules and the About JSON-LD. The footer is rendered once by the `(site)` layout and by `src/app/global-not-found.tsx` (see "Site footer" above); `/about`, `/privacy`, `/terms` and the 404 are prerendered.

**Pages admin (PGS-030..PGS-037, PGS-050, PGS-051; undrawn, OD-209).** `/admin/pages` (the list in the Education list card look and the Footer card in the Settings card look) and `/admin/pages/[key]` (the page editor in the Edit project look; the Not found page has one Content card and a 50% preview of the 404 row), both uncached owner reads (`readAdminPages`) with their own `loading.tsx`. The admin route table (`ADMIN_PAGE_ROUTES`) lists `/admin/pages/[key]` with its fixed keys (`ADMIN_PAGE_KEYS`), so `/admin/pages/contact` is the admin 404, as any unknown admin path. The editor registers its dirty field count with the unsaved-changes store (`pages:<key>`, `pages:footer`) and guards the browser Back with one extra history entry of the editor while it is dirty (after a save that entry stays, so one Back press stays on the editor). The SEO Pages card (`/admin/seo`) renders the registered page rows with their edit link and their own "In Google" switch (`PUT /api/admin/pages/:key/indexed` with the row's version: at once, put back on failure, the card reloaded on 409); the Home row keeps the site-wide indexing switch with its confirm.

**Integration seams (Pages final review).** (1) Contact: the footer's "Contact", the 404's and About's "Contact me" come only from the contact link provider (`registerContactLink`, PGS-064); `buildFooterView` leaves out a rendered home section with id `contact` (OD-75 (b): the Messages lane's Let's Talk section, `/#contact`) or any section at the provider's own anchor, so the menu lists Contact once, last. The contact lane's provider module must be imported for its side effect in the `(site)` layout, `src/app/global-not-found.tsx` and the `(admin)` layout (the Not found editor's preview calls `getContactHref()` in `admin/(shell)/pages/[key]/page.tsx`), and its read must be cached and tagged, so the footer read (`getFooter`, `cacheLife("days")`) picks up its tag. (2) `ADMIN_PAGE_ROUTES` must gain every other lane's admin routes when they merge (`admin-routes.test.ts` fails until then). (3) A cached read that failed (the contact provider, a section presence provider) is cached as "absent" for the footer's daily life until the next revalidation of one of its tags.

| Route | Access | Feature |
|---|---|---|
| Pages `/about`, `/privacy`, `/terms` (404 while not public, proxy decision), the global 404 | public, static | `src/app/(site)`, `src/app/global-not-found.tsx` |
| `GET /api/pages/:key`, `GET /api/footer` | public (`s-maxage=60`) | `src/features/pages` |
| `GET /api/admin/pages`, `PUT /footer`, `POST /media/process`, `GET|PUT /:key`, `PUT /:key/indexed` | owner, 256 KB body | `src/features/pages` |
| `/admin/pages`, `/admin/pages/[key]` (`about`, `privacy`, `terms`, `not_found`) | owner | `src/app/(admin)/admin/(shell)/pages` |

## Blog slice map (2026-12-08 plan)

**Blog (`src/server/db/schema/blog-post.ts`, `src/features/blog`).** Draft/publish/schedule, version and slug-redirect model (the Projects model plus `scheduled`), tag `blog`. **Time-aware visibility:** `lib/visibility.ts` is the one rule set with an injected clock: a post is public when `published`, or `scheduled` with `scheduledAt <= now`, so a scheduled post appears without a write. Every cached public read (`getPublicPosts`, `resolvePostSlug`, and the page reads built on them in `server/home.ts`: `getBlogHome` tagged `blog` + `site-settings` + `profile`, `getBlogListPage`, `getBlogPostView`) sets its `cacheLife` from `blogCacheLife`: `"max"` with no post waiting, else a revalidate of the seconds to the next due time clamped to 60..900 s (expire 1 year, so `/` and `/blog` stay prerendered); the outer page reads inherit it. The admin list promotes due posts to `published` (no revalidation: nothing public changes).

**Pages.** `/` renders `BlogSection` at its layout position (navbar link with it); `/blog` is static: the server passes every public row (capped at 500, dates formatted in the site time zone) to the client island `BlogList` / `BlogFilter`, which filter and page in the browser over `blogListView` (shared with `GET /api/blog`, BLG-022) with `?tag=` (replace) and `?page=` (push) through nuqs; Newer/Older are real links. `/blog/[slug]` is a prerendered shell (`generateStaticParams`) whose post renders per request from the tagged cached read (as Projects); its only own client code is the copy-link island. The cover and row thumbnails use the shared `R2Image` loader. An empty `/blog` answers 200 with the empty state and `noindex`.

**Proxy.** `src/proxy.ts` matches `/blog/:slug` only (not `/blog`, never a 404) and asks `blogRouteDecision` from the narrow entry `src/features/blog/proxy.ts`: a direct read through the shared route-status helper (1 s statement timeout, 1.5 s deadline, fail open) decided by `routeDecisionOf` with the visibility time rule: live public post `pass`; an old slug of a post public now `redirect` (308 `no-store`); unknown, draft or not yet due `missing` (404). The list page's `opengraph-image-<hash>` segment is excluded.

**Editor and preview.** The full-page editor autosaves (one save in flight, debounce, version carried forward, 409 stops autosave and keeps the text, 413 stops with one Try again, offline pauses; Publish/Schedule flush first). `/admin/blog/[id]/preview` renders the draft with the public post components (`PostHeader`, `PostBody`, `ShareRow` and `MorePosts` disabled) under the preview banner, owner-only, uncached, `noindex`.

| Route | Access | Feature |
|---|---|---|
| `GET /api/blog?tag=&page=`, `GET /api/blog/:slug` (old slug: 308; unknown, draft, not due: 404 `no-store`) | public | `src/features/blog` |
| Pages `/blog` (static), `/blog/[slug]` (static shell), `opengraph-image` of both (the post's per request, 404 for a hidden slug) | public | `src/app/(site)/blog` |
| `/api/admin/blog` (list, create, tags, media), `/:id` (read, delete, draft, publish, schedule, unschedule, discard, unpublish, duplicate) | owner | `src/features/blog` |
## Testimonials slice map (2026-12-08 plan)

**Testimonials (`src/server/db/schema/testimonials.ts`, `src/features/testimonials`).** One table `testimonials` (quote, name, role, company, initials override, optional photo key and its `-w128|256` variants, `visible`, `position`, per-row `version`) and the single-row `testimonials_order` (the order version). No draft, no slug, no rating: Save publishes (OD-225). One tag `testimonials`; every public surface (the cached `getVisibleTestimonials()`, `GET /api/testimonials`, the home section, the Sections summary, the nav count, the mobile Content row line and the Overview stats and checklist) goes through `lib/visibility.ts` (TST-008); the Overview activity lists saves of hidden testimonials too (owner history, admin only, TST-077). The home section (`TestimonialsSection` / `QuoteCard`, server components, no client island; a `ul` grid of one, two from md and three from lg columns, an odd last card spanning both columns at md) reads `getTestimonialsHome()`, a cached read (tags `testimonials`, `site-settings`) returning the same `testimonialListPayload` as the API, so page and API cannot drift (TST-022). A photo renders through the shared `Avatar` with the logo widths (`widths={LOGO_WIDTHS}`, so the srcset holds only the stored `-w128` and `-w256`). **Not in any menu:** `SECTION_META.testimonials.inNav` is `false` (OD-230), so `navbarSectionsOf` leaves it out of the navbar and the mobile menu (and any later footer menu built from the same list); the `#testimonials` anchor stays. No JSON-LD, no sitemap source, no SEO rule (OD-234). `/` stays static (`scripts/check-prod-routes.mjs`). **No routes:** `/testimonials` and `/testimonials/<anything>` are Next's 404; Testimonials adds no proxy matcher, no route-status read and no `opengraph-image`.

| Route | Access | Feature |
|---|---|---|
| `GET /api/testimonials` | public (`s-maxage=60`) | `src/features/testimonials` |
| `GET|POST /api/admin/testimonials`, `GET|PUT|DELETE /:id`, `PUT /order`, `POST /media/process` | owner, 64 KB body | `src/features/testimonials` |
## Messages slice map (2026-12-08 plan)

**Messages (`src/server/db/schema/{messages,contact-settings}.ts`, `src/features/messages`).** The `messages` table stores only what the visitor typed (name, email, message), the `source` (`section` or `page`), status, read flag, topic and timestamps: no IP address, user agent, referrer or cookie (OD-247); a Done message is purged after the retention days. The single-row `contact_settings` holds the form switches, topics, quick replies, retention, the reply-time and Book a call fields and the Contact page text and SEO; the contact email stays in `site_settings` and the social links in the published profile (OD-241). **No mail:** the platform sends no email (no provider, no env variable); a reply is written in the owner's own mail app and the inbox is the only notification (OD-244, OD-245).

**Public pipeline (`POST /api/contact`).** Origin must equal the site URL (403 otherwise), JSON only, an 8 KB cap; the per-client budget `contact` (5 per hour, keyed by an HMAC of the address, IPv6 by its /64) is spent before parsing; a filled honeypot (`contact_ref`, `HONEYPOT_FIELD`, read from the raw JSON) answers the normal 201 and stores nothing; a closed form answers 409 `form_closed`; with spam protection on, the signed single-use timing token (`GET /api/contact/token`, at least 3 s and at most 2 h old, its nonce spent once) must verify, else 400 `verification_failed`; only then is the site-wide budget `contactGlobal` (50 per hour) spent, refused as a distinct 429 `site_busy`; a duplicate within 10 minutes answers 201 and stores nothing (OD-246). Visitor text is untrusted: stored and answered as plain strings, rendered as text, never as HTML.

**The form (`LetsTalkForm`, the client island in `LetsTalkContent`).** Three steps with `?step` as nuqs URL state (typed values only in memory, never in the URL or storage); the prerendered Suspense fallback (`LetsTalkFormFallback`) is step 1 disabled without reading the URL, so `/` and `/contact` stay static, with a `<noscript>` notice offering the email. The token is fetched on the first focus, again past 90 minutes and right after any failed send; a send waits until its token is old enough for the server; `verification_failed` is retried once with a fresh token.

**Home section, Contact page and links.** `LetsTalkSection` renders at the layout's `contact` position (`id="contact"`) while the layout shows it and the content has a block (MSG-011); the `contact` section type is `inNav: false`, so the navbar's Contact Me button (to `#contact` on `/` when the section renders, `/contact` elsewhere) is not duplicated by a section link, and the footer lists "Contact" once through the Pages lane's contact link hook (`contactHref()`, registered at integration). `/contact` (static) renders `ContactPage`; `contactRouteDecision` in `src/proxy.ts` answers a real 404 while the page is off or empty and for anything below `/contact`. Every public read is a cached read tagged `contact`, `site-settings`, `profile` (and `homepage-layout` for the link).

| Route | Access | Feature |
|---|---|---|
| `GET /api/contact/token`, `POST /api/contact` | public (no-store; origin-checked, 8 KB) | `src/features/messages` |
| `GET /api/admin/messages`, `GET|PATCH|DELETE /api/admin/messages/:id`, `POST /:id/restore`, `POST /read-all` | owner, 16 KB body | `src/features/messages` |
| `GET|PUT /api/admin/contact-settings` | owner | `src/features/messages` |

## GitHub slice map (2026-12-10 plan)

**Snapshot model (`src/server/db/schema/github.ts`, migration `0018_github.sql`, `src/features/github`).** The public page never calls GitHub. The single-row table `github_snapshot` (`id = 1` check) holds the last good contribution calendar (`calendar` JSON, `total`, `fetched_at`) for one `username`, plus the last attempt, the last error code and a rate-limit reset time; it never holds the token. The username lives in `site_settings.github_username`; the token in the encrypted `secret` table under the allow-listed key `github.token`, written only by `saveSecret` and read only by `readSecret` in `server/refresh.ts` (every module that touches it starts with `import "server-only"`). `getGithubHome()` is a `"use cache"` read of that row and the username (tags `github` and `site-settings`, `cacheLife("max")`) returning `absent` (no username; or no calendar to show while no token is stored or the token was recorded as `token_unreadable`, OD-269 amended: only the token's metadata is read, never its value), `pending` (a stored token, no calendar yet), `error` (no calendar, last attempt failed) or `ready`. A snapshot whose username differs from the stored one is ignored, and a username change deletes the old snapshot in the same transaction (GHB-007), so another person's calendar is never shown under the new handle. A failed read rejects instead of caching `absent`; the page (`getGithubSectionView`), the presence hook and the hero stat treat a rejection as absent for that request and rethrow Next's digest errors (`unstable_rethrow`; the profile slice's `resolveHeroProofStats` does the same for every stat source).

**Why render never fetches.** `/` is prerendered (`cacheComponents`; `scripts/check-prod-routes.mjs` keeps it in the static shell list, GHB-069). Fetching inside the cached render would put a network call into the build and into every regeneration, and would tie the page to GitHub's availability and rate limit (OD-264). Instead every write that changes what `getGithubHome()` returns goes through `commitAndRevalidate([cacheTags.github, …])`, and the next request regenerates the page from the database (GHB-070).

**Refreshes (`refreshGithubSnapshot`).** Only four paths may call GitHub, all on the server: the owner's save (`PUT /api/admin/github`, when the username changed or a token was saved; a save that changes nothing GitHub-related answers `refresh: null`), Test connection (`POST /api/admin/github/test`), the daily Vercel cron (`GET /api/cron/github-refresh`, `vercel.json` `0 5 * * *`, public and input-free) and the public Retry (`POST /api/github/refresh`, same-origin, empty body). The client fetches only the constant `https://api.github.com/graphql` with a constant query (the validated username is only its `$login` variable), `redirect: "error"`, a 10 s timeout and a 1 MB body cap; each failure maps to one code, keeps the stored calendar and never throws past the service. **Throttles and single flight:** every refresh first claims the row with one conditional `UPDATE … RETURNING` that sets `last_attempt_at`; a caller that loses the claim answers `throttled` and makes no request. The claim requires `rate_limit_reset_at` to have passed (the reset is clamped to one hour) for every trigger; the cron also needs a calendar older than 20 h and no attempt in the last 10 min, the Retry no attempt in the last 10 min, so concurrent cron or Retry calls make one GitHub request. The owner's save and Test connection skip the age conditions. Budgets: `githubTest` 10 per 10 min per owner, `githubRetry` 5 per 10 min per client HMAC key (the contact client key).

**Public side.** The home `github` section (`GithubSection`, server components) renders the ready card (a `figure` with one labelled `role="img"` grid), the loading frame (`pending`) or the error frame (`error`); the Retry button is the only client island. The hero's third proof stat (`registerHeroProofStat("github-contributions", 3, …)`) reads the same cached `getGithubHome()` and is hidden when the layout hides the section (OD-273).

| Route | Access | Feature |
|---|---|---|
| `GET|PUT /api/admin/github`, `DELETE /api/admin/github/token`, `POST /api/admin/github/test` | owner, `no-store`, 8 KB body | `src/features/github` |
| `POST /api/github/refresh` | public (same-origin, empty body, `githubRetry`, throttled 10 min) | `src/features/github` |
| `GET /api/cron/github-refresh` | public (no input, answers `{ refreshed }` only, throttled 20 h) | `src/features/github` |

## Known gaps

- **Blog (2026-12-08):** a scheduled post shows on the cached `/` and `/blog` within the clamped `cacheLife` (60 s minimum) after its time, not to the second. Only the proxy follows the due time at once (a direct read): the post page's `getBlogPostView(slug)` is a cached read that inherits the same ≥ 60 s `cacheLife`, so a "missing" entry cached before the due time (by the share image route or a fail-open request) can last up to about 60 s after it (OD-189); during that window the page answers its notFound() backstop. The post page also loads the shared `R2Image` client loader (already in the layout's chunks). The `/blog` OG card is the generic generated card, not a reproduction of `2095:17397`. Media keys only earlier draft saves dropped are never swept (OD-260). The blog section is added to `src/app/(site)/page.tsx` next to the Tech stack section of `feat/tech-stack` only at integration.

- **Orphaned uploads (Experience).** A photo, logo or share image is uploaded to R2 and processed as soon as it is picked, before the role is saved. If the owner then removes the tile, discards the edits, leaves without saving or the save fails, the uploaded original and its WebP variants stay in the bucket with no row referencing them. Delete (EXP-005) only removes keys a saved draft or published snapshot references. There is no sweep yet; a later cleanup job can list `uploads/` keys older than a day that no profile, role or settings row references and delete them.
- **Orphaned uploads (Education).** An institution logo is uploaded and processed when it is picked in the sheet (EDU-010), before Save: a logo the owner then removes, replaces before saving, or leaves behind with Cancel, Discard or a failed save stays in the bucket with no row referencing it. A delete whose revalidation fails after the row is gone answers 500 and skips the logo cleanup (EDU-013 runs only after a successful revalidation), so those objects stay too, with no row to retry from. The later sweep (above) must include the `education` reference source.
- **Orphaned uploads (Tech stack).** A technology logo is uploaded and processed when it is picked in the sheet (TEC-012), before Save: a logo the owner then removes, replaces before saving, or leaves behind with Cancel, Discard or a failed save stays in the bucket with no row referencing it. A technology or group delete whose revalidation fails after the rows are gone answers 500 and skips the logo cleanup (TEC-015 runs only after a successful revalidation), so those objects stay too, with no row to retry from. The later sweep (above) must include the `tech-stack` reference source.
- **Orphaned uploads (Pages).** A body image of About, Privacy or Terms is uploaded and processed when it is inserted (PGS-007), before Save: an image the owner removes before saving, or leaves behind with Discard or a failed save, stays in the bucket with no row referencing it. The later sweep (above) must include the `pages` reference source.
- **Admin 404 status (PGS-075, PGS-037).** The signed-in admin 404 (an unknown admin path, `/admin/pages/contact` included) answers HTTP 200 with the admin Empty State; see "Admin 404" above.
- **Orphaned uploads (Testimonials).** A photo is uploaded and processed when it is picked in the sheet (TST-010), before Save: a photo the owner then removes, replaces before saving, or leaves behind with Cancel, Discard or a failed save stays in the bucket with no row referencing it (as EXP-091). A delete whose revalidation fails after the row is gone answers 500 and skips the photo cleanup (TST-013 runs only after a successful revalidation), so those objects stay too, with no row to retry from. The later sweep (above) must include the `testimonials` reference source.
- **Editor saves keep local edits (EXP-042, EXP-043).** After a save or a 409 Reload, fields the owner changed while the request was in flight keep the local value and every other field takes the server's (`keepLocalEdits`). Two tabs editing the same field still need the owner to choose (the 409 toast); there is no field-level merge UI.
