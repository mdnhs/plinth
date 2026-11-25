# Site settings and theme: spec

Feature code `SET`. Source: design spec sections 7, 8b, 17b; Figma admin Settings screens are built in Phase 3. Phase 2 delivers data, service, API and the server-side theme.

**Status: in progress**

**Delivered: SET-001..SET-012**

- Phase 2 scope delivered: the `site_settings` row, cached read, versioned update, public and admin API, encrypted secrets API, storage settings fields, the server-rendered theme without flash and its revalidation (SET-001..012, enforced through the Delivered line).
- Remaining for Phase 3: the admin Settings screens (general, theme, storage, secrets) from Figma. Their cases are added here when specified and go into the Delivered line when built.

## Data and service

- **SET-001** One `site_settings` row exists (enforced by a constraint); seed creates it with defaults (mode `system`, accent `green`, site title and description defaults come from the seed only).
- **SET-002** `getSiteSettings()` is a cached server read tagged `site-settings`; it never throws when the row is missing (returns the documented defaults).
- **SET-003** Updating settings validates with Zod (`mode` in light/dark/system, `accent` in the five accents, title 1 to 80 chars, description up to 200) and requires the current `version`; a stale `version` gives 409 `version_conflict` and changes nothing; success increments `version`. `version: 0` means "no row yet": a PATCH with `version: 0` creates the row when none exists, and gets 409 when it exists.
- **SET-004** After a successful update the cached server read (`getSiteSettings`, used by pages through the `site-settings` tag) reflects the change on the next request (test reads it after the save) and the response comes after revalidation (PLT-015). The public JSON route `GET /api/settings/public` is additionally cached by the CDN for up to 60 seconds (plus 300 seconds stale-while-revalidate), so it is eventually consistent by design; pages never depend on it.

## API

- **SET-005** `GET /api/settings/public` is public, returns only public fields (`mode`, `accent`, `title`, `description`) with `Cache-Control: public, s-maxage=60, stale-while-revalidate=300`.
- **SET-006** `GET /api/admin/settings` and `PATCH /api/admin/settings` require the owner (401 otherwise).
- **SET-007** `PUT /api/admin/settings/secrets/:key` stores an encrypted secret for keys in an allow list (`github.token`, `storage.r2.secretAccessKey`); unknown key gives 400; `GET /api/admin/settings/secrets` returns `[{ key, configured, updatedAt }]` and never a value; `DELETE` removes it.
- **SET-008** Storage settings (account id, bucket, access key id, public base URL) are plain fields in settings, validated (public base URL is https, bucket name rules); the secret access key goes through SET-007.

## Theme without flash

- **SET-009** Public pages render `<html class="dark?" data-accent>` from the saved database theme on the server; for `system` mode a tiny inline script in `<head>` sets the class from `prefers-color-scheme` before first paint, with no hydration mismatch.
- **SET-010** The public site layout is cacheable: it does not read cookies or headers (a build-time test proves the home route has a prerendered static shell: `scripts/check-prod-routes.mjs` after `pnpm build`). Consequence: `next build` needs a reachable, migrated database (see docs/architecture.md, "Theme on the server").
- **SET-011** Dev gallery and admin keep the cookie override (`plinth-mode`, `plinth-accent`); the cookie never affects public routes (test: a public request with cookies still gets the database theme).
- **SET-012** Changing the theme in settings revalidates `site-settings` so the next public request shows it (unit level with a memoized stand-in for the cache; end to end on `next start` against the test branch in `e2e/platform/theme.spec.ts`).
