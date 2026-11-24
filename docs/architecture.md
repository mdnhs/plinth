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
