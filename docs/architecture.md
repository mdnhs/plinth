# Architecture notes

Decisions that shape the whole app. Add a section when a choice affects more than one feature.

## Theme on the server

**Two root layouts (route groups).** There is no `src/app/layout.tsx`. The app has two root layouts, each with its
own `<html>`/`<body>` (fonts, `globals.css`, metadata and viewport come from `src/app/_root/document.ts`):

- `src/app/(site)/layout.tsx`, the public site (`/` and every later public page). Theme: `getPublicTheme()`.
- `src/app/(dev)/layout.tsx`, the dev-only routes (`/dev/...`, the component gallery). Theme: `getRequestTheme()`.

The admin (Phase 3) gets its own `(admin)` group and root layout with the cookie override (admin preview); it is
not created before it has a page. Navigating between groups is a full page load (Next route-group caveat), which
is fine: public, dev and admin never link to each other in-app. Unmatched URLs (and the proxy's
`/_dev-route-disabled` rewrite) use Next's built-in 404, which needs no root layout.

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

**Dev (and later admin) theme (DSN-007, SET-011).** `getRequestTheme()` reads the cookies `plinth-mode`
(`light|dark`) and `plinth-accent` (`green|blue|violet|orange|rose`); `parseTheme` matches each value exactly
against a fixed allow-list, so raw cookie text never reaches an attribute; anything else falls back to `light` /
`green`. It never reads the saved settings. The `(dev)` root layout sets `export const instant = false`: attributes
on `<html>` cannot be behind `<Suspense>`, so reading cookies there must block, and without it the build fails
("encountered uncached or runtime data during prerendering"). That makes only the dev routes request-bound; the
public group is a separate root layout and keeps its static shell. The cookies never affect public routes: the
public layout does not read them, and the proxy matcher covers only `/dev`.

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
- **One error shape (PLT-002):** `{ "error": { "code", "message", "requestId" } }`, built only by `apiError(c, status, code, message, extra?)`. Unknown route is 404 `not_found`; any thrown error is 500 `internal` with no stack or message (the cause is logged with the request id); a 4xx `HTTPException` (e.g. malformed JSON) is 400 `bad_request`.
- **Validation (PLT-003):** use `validate(target, zodSchema)` before the handler. Failure is 400 `validation_failed` with `error.issues: [{ path, message }]`. Issues touching secret-looking fields (password, token, code, key, ...) are redacted to `path: ["[redacted]"]`, `message: "Invalid value"`, so neither names nor values are echoed.
- **Coarse rate limit (PLT-004/005):** in-memory, per server instance, 120 requests per 60 s per client key on `/api/*`, `/api/health` exempt; the next request gets 429 `rate_limited` with `retry-after`. Client key is the first `x-forwarded-for` address (platform-set), then `x-real-ip`, then `"unknown"`. This only blunts floods; precise budgets (auth, totp, contact, upload) use the Postgres limiter (PLT-006+).
- **Types:** `AppEnv` (`Variables: { requestId; owner? }`) is the Hono generic for every app and sub-router; import everything through `src/server/middleware/index.ts`.

## Cache tags and revalidation

- Every tag comes from `cacheTags` / `tagFor` in `src/server/cache/tags.ts`; no tag string is written anywhere else.
- Mutations go through `commitAndRevalidate(tags, work)`: `work` runs once, then each tag (deduplicated) is revalidated.
- API used (Next 16.4 docs): `revalidateTag(tag, { expire: 0 })`. `updateTag` is Server Action only, so it cannot be used in Hono route handlers. The single-argument `revalidateTag` is deprecated, and `profile="max"` serves stale content while refreshing, which breaks read-your-writes. `{ expire: 0 }` expires the entry at once, so the next read waits for fresh data.
- If a tag fails, the remaining tags are still attempted, then `RevalidateFailedError` is thrown. The error handler answers 500 `revalidate_failed` ("saved but refresh failed"): the write stands and the client retries. If `work` throws, nothing is revalidated and the error propagates unchanged.
- Site settings: pages read `getSiteSettings()` (a `'use cache'` entry tagged `site-settings`, `cacheLife("max")`), which a settings write expires at once. The public JSON route `GET /api/settings/public` also sends `Cache-Control: public, s-maxage=60, stale-while-revalidate=300`, so CDN copies may lag a save by up to 60 s plus 300 s stale-while-revalidate; it is eventually consistent by design and pages never depend on it.

## SEO and security headers

- `src/features/seo`: `buildMetadata({ title?, description?, path, image?, type? })` for every public page's `generateMetadata` (cached settings only, so pages keep their static shell), `buildRootMetadata()` for the (site) layout (`metadataBase` from `NEXT_PUBLIC_SITE_URL`, title template `%s | <site title>`), `registerSitemapSource` (a slice registers its URLs from a module `src/app/sitemap.ts` imports; sources must read cached, tagged queries), `jsonLd` / `<JsonLd>` (escapes `<`, `>`, `&`, U+2028/2029). `src/app/sitemap.ts`, `src/app/robots.ts` and `src/app/(site)/opengraph-image.tsx` are thin wrappers. A page that passes no `image` gets the default OG image (served at `/opengraph-image-<hash>` because it sits in the (site) group) (rendered from the cached settings, so a settings save regenerates it); an explicit `image` overrides it.
- Headers: `src/server/security-headers.ts`, used by `next.config.ts` `headers()`. The CSP is a static header because the public pages are prerendered shells (SET-010): no nonce. Ruling: `script-src 'self' 'unsafe-inline'` (plus `'unsafe-eval'` in development). Next inlines per-page RSC flight scripts (`self.__next_f.push`) that no build-time hash list can cover, and adding any hash or nonce next to `'unsafe-inline'` makes CSP2+ browsers ignore `'unsafe-inline'` and block them. Next's experimental SRI covers only external chunks, so it is not enabled. The system-theme script's hash (`systemThemeScriptHash`, pinned by a test) is ready for a hash/nonce policy on dynamic routes (admin) later. `img-src` allows `https:` because the storage host is a database setting, and `connect-src` allows `https://*.r2.cloudflarestorage.com` (R2's fixed endpoint format) for browser presigned PUT uploads; the media phase may narrow both once the storage host is known. Consequence of `'unsafe-inline'`: the CSP gives no protection against injected inline script on any route (admin included); XSS defence relies on React escaping, the Tiptap allow-list and `jsonLd`; the CSP limits external script origins, plugins, framing, base and form targets. HSTS is two years without `includeSubDomains`/`preload` (owner decision, `docs/deployment.md`). `/admin`, `/api` and `/dev` also get `X-Robots-Tag: noindex, nofollow`.
