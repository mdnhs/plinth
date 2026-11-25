# Architecture notes

Decisions that shape the whole app. Add a section when a choice affects more than one feature.

## Theme on the server

**Where:** `getRequestTheme()` in `src/server/theme.ts` is the single source of the theme for a request.
`src/app/layout.tsx` calls it and puts `class="dark"` (or no class) and `data-accent="<accent>"` on
`<html>`. The pure model (`Theme`, `defaultTheme`, `parseTheme`, `themeAttributes`, cookie names) lives in
`src/shared/lib/theme.ts` so the client `ThemeSwitcher` can share it.

**Inputs today:** cookies `plinth-mode` (`light|dark`) and `plinth-accent`
(`green|blue|violet|orange|rose`). `parseTheme` matches each value exactly against a fixed allow-list, so
raw cookie text never reaches an attribute; anything else falls back to `light` / `green`.
**Phase 2 precedence (one rule):** `getRequestTheme()` reads the owner's saved theme from the database.
On the public site the database value always wins, so the owner controls the theme from the admin. The
cookies apply only on dev/gallery routes and in admin preview. Do not read the theme anywhere else.

**Why the layout blocks:** with `cacheComponents`, `cookies()` must be read inside `<Suspense>` or the
segment must opt into blocking. Attributes on `<html>` cannot be behind `<Suspense>` (the document root
cannot suspend). The Next.js docs offer two ways out:

1. Prerender a default theme and fix it with a blocking inline script that reads the cookie before
   paint, plus `suppressHydrationWarning` on `<html>`. Rejected: DSN-007 requires the **server HTML**
   to carry the theme (no-JS visitors, crawlers and screenshots must see it).
2. Read the cookie in the root layout and set `export const instant = false` there. **Chosen.**

Without `instant = false` the build fails on `/_not-found` ("encountered uncached or runtime data during
prerendering"), because every route inherits the root layout.

**Trade-offs:**

- Every route is dynamic (`ƒ` in `next build`); there is no static shell. Each page is rendered per
  request and the first byte waits for the root layout. This is cheap today (a cookie read) but the Phase
  2 database read must stay fast (one small cached query).
- `instant = false` on the root layout also disables static-shell validation for the whole app, and
  client navigations through it may block. Child segments are still validated for instant navigation.
- Reading the theme from the database in a later phase should use `"use cache"` with a tag that the
  admin revalidates on save, so the per-request cost stays a cache hit.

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
