# Site settings and theme: spec

Feature code `SET`. Source: design spec sections 7, 8b, 17b; Figma admin Settings screens are built in Phase 3. Phase 2 delivers data, service, API and the server-side theme.

**Status: in progress**

**Delivered: SET-001..SET-012, SET-020..SET-026, SET-030..SET-032, SET-035..SET-038, SET-040..SET-047, SET-049**

- Phase 2 & 3 delivered: `site_settings` table & cached/uncached services, encrypted secrets, theme, and `/admin/settings` UI cards (General, SEO & sharing, Account & security, Storage).
- Remaining: deferred out-of-scope settings cards (Contact form, Backup & maintenance). The GitHub username and token UI is the GitHub slice (`docs/features/github/spec.md`, GHB-040..GHB-048); its API writes the username through this feature's `writeSiteSettings` (GHB-031).

## Data and service

- **SET-001** One `site_settings` row exists (enforced by a constraint); seed creates it with defaults (mode `light`, accent `green`, site title and description defaults come from the seed only); a missing row reads as the same defaults (SET-002). `system` stays a valid choice the owner can save (SET-003, SET-009).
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

## Admin screens (Phase 3)

Figma: Settings `99:3409` (General `99:3570`, SEO & sharing `99:3628`, Storage `2092:16773`; Account & security is in the auth spec), Mobile Site `109:5316` (settings rows), States & feedback `101:4462`. Out of scope: Contact form `99:3684`, Backup & maintenance `99:3787`. Owner questions: OD-68..OD-74, OD-71 (theme).

### Page

- **SET-020** `/admin/settings` matches `99:3409` at 1440 (Light, Dark, one non-green accent): page header "Settings" / "Site-wide options. Each section saves on its own.", a 200-wide sub-nav as drawn in `99:3558` (items padding 8/12, 2 apart, Label/Nav `muted-foreground`, the current one `muted` with Label/Strong; General, Appearance (no Figma node, OD-71), SEO & sharing, Contact form (the Messages slice, MSG-062), Account & security, Storage, GitHub (GHB-040); Backup & maintenance is not rendered until its slice) and the stacked section cards in that order.
- **SET-021** Sub-nav links are in-page anchors (`#general`, `#appearance`, `#seo`, `#contact`, `#account`, `#storage`, `#github`); the active item follows scroll (`useScrollSpy`) and is `aria-current="location"`; anchors land below the sticky topbar.
- **SET-022** Each card loads its values on the server (`getSiteSettings` plus the secrets list) and saves independently with its own button; a save sends only that card's fields plus the current `version` and, on success, stores the returned `version` so the next card's save does not conflict.
- **SET-023** A card with edits registers in the unsaved-changes store (ADM-036); leaving the page with a dirty card triggers ADM-037; the save button is enabled only while its card is dirty and valid.
- **SET-024** Save states per card: Saving (button disabled, loading), success toast ("<Section> saved", OD-60), 400 field errors (ADM-063), 409 `version_conflict` error toast and input kept (ADM-065), 401 → ADM-007.
- **SET-025** After any successful save the `site-settings` tag is revalidated before the response (SET-004), so the public site shows the change on the next request (e2e: save the title, read `/`).
- **SET-026** At 390 (ADM-034) the sub-nav is hidden, cards stack full width, two-column rows become one column; `/admin/settings#seo` and `#account` from the mobile Site rows scroll to their card.

### General

- **SET-030** Fields: "Site title" (required, 1..80, SET-003) and "Contact email" (mail icon, optional, valid email, max 254, helper "Shown in Let’s Talk.", OD-216). "Save general" sends `{ title, contactEmail }`.
- **SET-031** Domain row (globe icon): host of `NEXT_PUBLIC_SITE_URL`, "HTTPS active · managed by your hosting provider", badge "Connected". Read-only, no check is performed (OD-68).
- **SET-032** Validation messages appear on blur and on save (ADM-063); an empty title gives "Site title is required" style errors (copy follows the `101:4462` pattern).

### SEO & sharing

- **SET-035** Fields: "Meta title" with counter "n / 60" and "Meta description" (textarea) with counter "n / 160" and helper "Leave empty to use your hero bio."; counters turn to the error colour past the limit and saving is blocked. Mapping to stored fields: OD-69 (default: Meta title = new `metaTitle`, empty means the site title; Meta description = the existing `description`, limit lowered from 200 to 160).
- **SET-036** "Share preview" card renders the OG image (`OG Image` instance `2095:17177`), the upper-cased host and the meta title, and updates live while typing (client component: live preview).
- **SET-037** "Replace image" (upload icon) with the hint "1200 × 630": picks a jpeg/png/webp/avif file, uploads it through `POST /api/admin/storage/presign` (MED-004) and saves the returned key as `ogImageKey`; storage not configured (409 `storage_not_configured`) shows the error toast with a link to the Storage card; images that are not 1200x630 are accepted or rejected per OD-70. Until an image is set the default OG image (SEO-005) is shown.
- **SET-038** "Save SEO" sends `{ metaTitle, description, ogImageKey }`; the default OG image route and `buildMetadata` use them (SEO-001, SEO-005 revalidate through `site-settings`).

### Storage

- **SET-040** Status row (image icon): bucket name and "Connected" badge when the last connection test succeeded; the "248 files · 1.2 GB used · last upload 3 hours ago" details are not shown in Phase 3 (no media table yet, OD-72). Not configured and failed states have no node: OD-72 (default: "Not configured" muted badge when any field or the secret is missing; "Connection failed" destructive badge with the last reason).
- **SET-041** Fields and helpers exactly as `2092:16773`: Account ID ("From your provider's dashboard, top right."), Bucket ("Lowercase, no spaces."), Access key ID ("Create an API token with read & write access to this bucket only."), Secret access key (key icon, "Stored encrypted. Paste a new key to replace it."), Public base URL (link icon, "Files load from here, e.g. <base>/projects/cover.jpg", example built from the field value). Validation: SET-008 rules shown with the ADM-063 pattern.
- **SET-042** Secret access key is write-only: when configured (`GET /api/admin/settings/secrets` `configured: true`) the field shows a fixed-length dot mask that is not the value and is not sent; typing replaces the mask; an empty field on save keeps the stored secret. When the stored secret cannot be decrypted (409 `storage_not_configured` asking to re-enter it, MED notes), the field shows an error "re-enter the key" state (copy OD-60) and the status row shows "Not configured".
- **SET-043** "Save storage" sends `PATCH /api/admin/settings` `{ storage: {...}, version }` and, when a new key was typed, `PUT /api/admin/settings/secrets/storage.r2.secretAccessKey`; if the secret call fails after the fields saved, the error toast says the key was not saved and the field stays dirty (atomic endpoint proposed below).
- **SET-044** "Test connection" (refresh icon, outline) calls `POST /api/admin/storage/test` on the saved values; it is disabled while the card is dirty (save first; OD-73). Result: success toast and "Connected"; `{ ok: false, reason }` shows an error toast with a readable reason for `bad_credentials`, `bucket_not_found`, `network` (MED-003) and the failed status; the button shows a loading state while running.
- **SET-045** CORS rule: a "CORS rule" row under the fields shows the JSON from `GET /api/admin/storage/cors-rule` (MED-005) in a read-only mono block with a "Copy" button and the hint to paste it into the bucket's CORS settings. Not in Figma: placement and copy OD-74.
- **SET-046** The secret value never appears in any response, HTML, log or client state other than the input the owner typed (test: page HTML and `GET` responses contain no secret).

### Access, states and accessibility

- **SET-047** Every settings API call requires the owner (401 otherwise, SET-006); the page itself redirects when signed out (ADM-004).
- **SET-048** Loading: card skeletons while server data streams; read failure renders the card with an error row and Retry (OD-60).
- **SET-049** Fields have visible labels, helpers and errors linked with `aria-describedby`, counters announced politely, switches and buttons reachable by Tab; axe clean in Light and Dark.

### Appearance (owner decision OD-71 (b), no Figma node)

Built from the existing Settings card parts (`99:3570` shell, header, body, footer), the Segmented Control (`115:788`) and the accent tokens (`[data-accent]` in `src/styles/tokens.css`); there is no Figma node for it.

- **SET-050** An "Appearance" card ("Theme of the public site.") sits after General; sub-nav item "Appearance" (`#appearance`) is second, included in the scroll-spy (SET-020, SET-021). At 390 it stacks like the other cards (SET-026).
- **SET-051** "Mode" is a three-option segmented control (Light / Dark / System, radiogroup with arrow keys) with the helper "System follows each visitor’s device setting."
- **SET-052** "Accent" is a radiogroup of five round swatches (Green, Blue, Violet, Orange, Rose), each coloured by its own `data-accent` token (`accent-500`, no hex in the component), with an accessible name and `aria-checked`; the selected swatch has a `foreground` ring; roving tabindex with Arrow keys, Home and End move and select; the helper names the selected accent.
- **SET-053** "Save appearance" is enabled only while the card is dirty (and online); it sends only `{ mode, accent, version }` and follows SET-022..SET-024: Saving…, success toast "Appearance saved", 400 field errors under Mode/Accent, 409 `version_conflict` error toast with the choice kept, unsaved-changes key `settings:appearance`.
- **SET-054** The page itself is not re-themed live; after the save revalidates `site-settings` (SET-004, SET-012) the public `<html>` carries the saved `data-accent` and, for `dark`, the `dark` class (`system` uses the inline script, SET-009). The admin keeps its cookie override when present, else the saved theme (SET-011).

### Data model and API additions (for the plan writer)

- `site_settings` new columns: `contact_email text null` (SET-030), `meta_title text null` (max 60, SET-035), `og_image_key text null` (SET-037), `storage_last_test_at timestamptz null`, `storage_last_test_ok boolean null`, `storage_last_test_reason text null` (SET-040). Zod: `contactEmail`, `metaTitle`, `ogImageKey` (must be a server-generated `uploads/...` key), description max 160 (OD-69).
- `POST /api/admin/storage/test` stores the result in the three `storage_last_test_*` columns (no `site-settings` revalidation needed: admin reads uncached or the tag is revalidated).
- Optional `PUT /api/admin/storage` (owner): fields + optional secret in one transaction (SET-043).
- `GET /api/settings/public` unchanged (no contact email until the Let's Talk slice decides).
- GitHub username (`github.username`, schema exists) has no Phase 3 screen; it is edited with the GitHub slice.
