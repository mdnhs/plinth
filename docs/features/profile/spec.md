# Profile & hero: spec

Feature code `PRO`. Source: design spec sections 7, 8b, 9, 9b, 17b; master plan Phase 4.

**Status: done**

**Delivered: PRO-001..PRO-008, PRO-010..PRO-016, PRO-020..PRO-027, PRO-030..PRO-035, PRO-040..PRO-045**

Figma (file `bzm1eqfWbHOL4v1d5t1ezK`):
- Admin desktop: `Admin v2 — Profile & hero` (`96:2488`), `Admin v2 — Profile & hero · Choose cover background` (`135:4979`), `Dialog / Cover background` (`135:5256`)
- Admin mobile: `Mobile — Cover background` (`135:6425`), plus navigation rows `Row / Profile & hero` (`108:4927`) and `Row / Hero` (`109:5375`)
- Public Hero breakpoints: `Row / Hero` 1920 (`54:3706` in `2062:5743`), `Row / Hero` 1440 (`2019:923` in `2062:5744`), `Row / Hero` 768 (`65:2584` in `65:2569`), `Row / Hero` 390 (`65:688` in `2062:6940`)
- Cover backgrounds library: `Cover backgrounds (React Bits)` (`S 133:312`, 64 component nodes documented in `docs/features/cover-backgrounds/install-notes.md`)

Owner questions (proposed defaults recorded below; confirmed before `plan.md`): `OD-82`..`OD-89` in `docs/figma-issues.md`.

## Data model, draft/publish & cache

- **PRO-001** Single-row `profile` table (`id = 1` check constraint, optimistic-locking integer `version`): stores published profile fields (`fullName`, `location`, `headline`, `tagline`, `bio`, `avatarKey`, `avatarVariants`, `resumeKey`, `resumeFileName`, `resumeSizeBytes`, `resumeUploadedAt`, `primaryCtaLabel`, `secondaryCtaLabel`, `coverBgKey`, `coverBgConfig`, `showStatusBadge`, `openToWork`, `socialLinks`) alongside a nullable JSONB `draft` column (same editable shape) and `draftUpdatedAt` / `publishedAt` / `updatedAt` timestamps.
- **PRO-002** `getPublishedProfile()` is a cached server read tagged `cacheTags.profile` (`"profile"`); public identity keys off `publishedAt`: when no row exists, the row was never published (draft only) or the table is missing, it returns `null` (never throwing, never invented content). `readAdminProfile()` reads the uncached row (`draft ?? published projection`, `hasDraft`, `version`, `draftUpdatedAt`, `publishedAt`); with nothing published the editor starts empty (no name, bio, location or links; only the button labels and cover background start at the table's column defaults). The default seed (`pnpm db:seed`) creates no profile; a fictional sample profile exists only in `src/server/db/seed-sample.ts`, seeded with `--sample` on the test branch.
- **PRO-003** Saving a draft (`PUT /api/admin/profile/draft`) validates with Zod, enforces the current `version` (409 `version_conflict` when stale, `version: 0` allowed only when no row exists), updates only `draft` and `draftUpdatedAt`, increments `version`, and leaves public cached reads unchanged. A first save (`version: 0`) creates the row with empty published columns and `publishedAt` null, so it publishes nothing.
- **PRO-004** Publishing (`POST /api/admin/profile/publish`) validates all publishable constraints (non-empty `fullName`, valid `coverBgKey`, valid `socialLinks` URLs/emails, headline/bio bounds), writes the payload into both published columns and clears `draft` (or marks draft clean), increments `version`, and calls `revalidateTag(cacheTags.profile)` before returning so public pages reflect changes immediately (PLT-015).
- **PRO-005** Discarding a draft (`POST /api/admin/profile/discard`) clears `draft` (setting it back to `null` / matching published) with `version` check so reloading `/admin/profile` restores the last published version.
- **PRO-006** Cover background configuration (`coverBgConfig`) is validated strictly: `slug` in the 64-item registry, `useBrandColors` boolean, `speed` integer `0..100`, `intensity` integer `0..100`, `pauseOffscreen` boolean. Invalid keys or out-of-range numbers return `400 validation_failed`.
- **PRO-007** Social links validate platform (`github`, `linkedin`, `facebook`, `x`, `website`, `email`), URL (`https://` or `http://` for web platforms, valid email / `mailto:` for `email`), `enabled` boolean, and deterministic `order` integer. Maximum 10 links.
- **PRO-008** Public JSON endpoint `GET /api/profile/public` exposes only public profile fields (plus resolved R2 public URLs, never raw credentials or draft values) with `Cache-Control: public, s-maxage=60, stale-while-revalidate=300`; before a profile is published it answers 404 `not_found` (not cached).

## Media uploads & Sharp variants (Phase 4 storage extension)

- **PRO-010** Extend upload support for profile assets:
  - Avatar (`image/jpeg`, `image/png`, `image/webp`, `image/avif`, max 10 MB; SVG rejected as in MED-004).
  - Resume (`application/pdf`, max 10 MB) via `POST /api/admin/storage/presign` (or `kind: "pdf"` parameter on presign).
- **PRO-011** Post-upload verification & `sharp` WebP pipeline (`POST /api/admin/profile/media/process`): reads the uploaded object from R2 via `getStorage()`, checks magic bytes (`JPEG/PNG/WebP/AVIF` or `%PDF-` for resume), byte length (`<= 10 MB`) and, for images, the decoded size (at most 40 megapixels, checked from the header before decoding; `sharp` also runs with `limitInputPixels`); rejects spoofed files cleanly and deletes invalid temporary objects. Every stored or processed key must have the server-generated shape (`uploads/<yyyy>/<uuid>.<ext>`, avatar variants `-w128|256|512.webp`; one shared schema in `src/shared/lib/upload-key.ts`, also used for `ogImageKey`), and a key referenced by the profile (published or draft) or by the settings share image is never deleted (an unknown reference state counts as referenced).
- **PRO-012** For valid profile photos, generates three lossless/high-quality WebP variants with `sharp` (`128x128`, `256x256`, `512x512`, square center cover crop + metadata stripped via `.rotate()`), writes them back to R2 under `uploads/<yyyy>/<id>-w<size>.webp`, then deletes the original upload (its EXIF/GPS metadata never stays public; if a variant write fails, the variants already written and the original are removed and the request fails; a failed delete of the original after success is logged), and returns `{ key, variants: [{ width, key }], width, height }` for storage on the profile draft. Images smaller than `400x400` still process if forced or return a clear validation error per dimension rule.
- **PRO-013** Custom `next/image` loader (`src/shared/lib/r2-image-loader.ts`) selects the smallest generated WebP variant whose width >= requested `width` (or largest available) using the runtime `storagePublicBaseUrl`, and handles local `public/` fallback assets cleanly without requiring build-time `remotePatterns`.
- **PRO-014** When R2 storage is not configured, `/api/admin/storage/presign` and `/api/admin/profile/media/process` return `409 storage_not_configured` (MED-002); the UI disables upload buttons or displays a clear inline alert/toast with a link to `/admin/settings#storage`.

## API routes

- **PRO-015** `GET /api/admin/profile`, `PUT /api/admin/profile/draft`, `POST /api/admin/profile/publish`, `POST /api/admin/profile/discard`, and `POST /api/admin/profile/media/process` all require an authenticated owner session (`requireOwner`, 401 otherwise) and validate payloads with Zod.
- **PRO-016** Upload presign and media processing share the Postgres-backed `"upload"` rate-limit bucket (after storage-configured check so 409 does not consume quota, per MED-004).

## Admin screens (`/admin/profile`)

- **PRO-020** Desktop 1440 (`96:2488`): Breadcrumb `Content / Profile & hero`, header "Profile & hero" + description + "View on site" button (`/` in new tab), two-column layout (720px form column + 360px sticky preview column), and floating `SaveBar` (`87:837`). Visual & strict parity in Light, Dark, and non-green accent.
- **PRO-021** Identity card (`96:2649`):
  - Profile photo row (`96:2653`): circular 72px avatar preview (or initials fallback when removed), helper copy `Square JPG or PNG, at least 400 × 400. Shown in the hero and the admin.`, `Remove` button (clears avatar from draft) and `Replace` button (triggers file picker + R2 upload).
  - Cover background selector (`96:2678`): live mini preview with `Active on site` indicator, background name, category/settings summary, `Customize` button, and `Change background` button, plus `Animations pause for visitors who prefer reduced motion. No image upload needed.` helper.
  - Full name (required, 1..80 chars) and Location (location pin icon, 0..80 chars).
  - Headline (`0..48` chars with live `N / 48` counter, `OD-82` optional bold Hero intro tagline if approved).
  - Status badge box (`96:2747`): live pill preview + `Show badge` switch + `Open to work` switch (`OD-87` company lookup hook + fallback).
- **PRO-022** Bio card (`96:2763`): `Short bio` textarea (`0..280` chars with `N / 280` counter) and helper `Visitors see the whole thing — no "read more".`
- **PRO-023** Buttons & links card (`96:2775`):
  - `Primary button` (1..32 chars, helper `Scrolls to Let's Talk`) and `Secondary button` (1..32 chars, helper `Opens your resume PDF`).
  - `Resume file` row (`96:2807`): displays filename, `PDF · <size> · uploaded <date>` (or empty prompt `"No resume uploaded yet"` when absent), `Preview` button (disabled when no PDF; opens PDF URL in new tab), and `Replace` / `Upload PDF` button.
  - `Social links` (`96:2836`): drag-to-reorder AND keyboard-reorderable list (`Space`/`Enter` grab + Arrow Up/Down or move buttons for accessibility), platform icon prefix, input for URL/email, enable/disable Switch, remove button (for removable rows), plus `+ Add link` button (`OD-86`).
- **PRO-024** Right preview column (`96:2911`):
  - `Card / Hero preview` (`96:2912`): live animated Cover background (reacting instantly to Customize/Picker selection), overlapping 64px Avatar, Status badge, Name, Headline, active Social icons, Bio excerpt, Primary & Secondary button previews.
  - `Card / Search preview` (`96:2950`): `HOW GOOGLE SHOWS YOU`, `<Full name> — <Headline>`, site host, Bio snippet — updates live as the owner types without network requests.
- **PRO-025** SaveBar & dirty state (`ADM-035..ADM-038`): edits update the unsaved-changes store immediately (`Unsaved changes · N fields edited`), enabling `Discard` and `Save draft` and triggering the `Leave without saving?` dialog on navigation or `beforeunload` on reload. `Save draft` persists draft and updates status to `All changes saved · Draft · <time>`; `Publish` persists and clears draft status.
- **PRO-026** Validation & error states (`ADM-063..065`): inline errors on blur and save (e.g., empty Full name, headline > 48, bio > 280, invalid social URL), error summary banner + focus/scroll to first invalid field, 409 `version_conflict` toast preserving edits, offline banner disabling saves (`ADM-064`), 401 expiry redirect (`ADM-007`).
- **PRO-027** Mobile 390 admin (`ADM-034`, `OD-85`): single-column stacked form cards with detail `MobileAppBar` (`< Profile & hero`), bottom `MobileActionBar` (`107:4960`) when dirty/draft, 44px minimum touch targets, zero horizontal overflow.

## Cover background library & picker

- **PRO-030** React Bits cover registry (`src/features/cover-backgrounds`): installs/vendors the 64 mapped React Bits backgrounds from `docs/features/cover-backgrounds/install-notes.md` (with `three`, `ogl`, `vgpu` as needed), each loaded lazily via `next/dynamic(..., { ssr: false })` inside a unified `CoverBackgroundCanvas` wrapper so heavy WebGL code splits cleanly per selected key.
- **PRO-031** Each cover background reads normalized props from `coverBgConfig`: `useBrandColors` (maps palette stops to the active accent CSS variables `--accent-500`, `--accent-600`, `--accent-300`), `speed` (`0..100` mapped to speed factor), `intensity` (`0..100`), and `pauseOffscreen`.
- **PRO-032** Performance & safety:
  - Uses `IntersectionObserver` when `pauseOffscreen` is true to pause animation loops when the cover leaves the viewport.
  - Honors `prefers-reduced-motion: reduce` (renders static canvas/gradient fallback or zero speed).
  - Catches WebGL initialization errors gracefully with an ErrorBoundary + CSS gradient fallback derived from the active theme accent (critical for low-end devices & headless browsers without GPU).
- **PRO-033** Desktop Cover picker Dialog (`135:5256`, 1160×780): opened by `Change background` or `Customize`, featuring search input, 7 category chips with live counts (`All · 64`, `Lines & waves · 16`, `Light & rays · 16`, `Particles · 8`, `Grids · 7`, `Liquid · 10`, `Retro · 7`), `Interactive only` toggle, scrollable 4-column grid of tiles with `● Active` badge on the applied background and green checkmark ring on the selected tile.
- **PRO-034** Details panel (`135:6167`, 340px right column): live animated preview (`Live preview · animating` badge, switching to static indicator under reduced motion), selected name & category/description, `Use brand colors` switch, `Speed` slider (`%`), `Intensity` slider (`%`), `Pause when off screen` switch, and footer with active indicator, `Cancel` (discards uncommitted picker changes), and `Apply <Name>` (updates draft form state).
- **PRO-035** Mobile Cover picker (`135:6425`, 390×844): 2-column grid, horizontally scrollable category chips, bottom bar with `Active now: ... · selected: ...`, `Customize` button (opens bottom sheet/drawer containing the `PRO-034` sliders & toggles), and `Apply <Name>`.

## Public Hero & platform integration

- **PRO-040** Public Hero section component (`HeroSection`) matching Figma breakpoints 1920 (`54:3706`), 1440 (`2019:923`), 768 (`65:2584`), and 390 (`65:688`): 28px side stripe rails on 1440/1920/768 (mobile full-bleed cover `390x150`), animated React Bits `Cover` (`224` desktop, `200` tablet, `150` mobile) with subtle bottom/edge vignette, overlapping circular `Avatar` (`128px` desktop/tablet, `96px` mobile), optional `StatusBadge`, H1 `Name`, `Headline · Location` (`location-01`), optional bold intro line (`OD-82`), full `Bio`, `SocialButtons` (44×44 IconButtons, enabled links only), `Primary` & `Secondary` CTA buttons (`View Resume` opens PDF in new tab or is hidden/disabled when no PDF is uploaded), and optional `ProofStats` slot (`OD-84`).
- **PRO-041** Public `/` page renders `<HeroSection />` reading cached `getPublishedProfile()` (`OD-83`); with no published profile it renders a neutral empty state (`HeroEmptyState`: the site title and description from settings only, no identity, links or buttons; no Figma node yet), plus `StickyNavbar` scroll reveal trigger once hero leaves viewport (`OD-40`/`hero` threshold from design system!). Static shell cacheability (`SET-010`, `check-prod-routes.mjs`) remains preserved (no `cookies()`/`headers()` in `(site)` layout or `/`).
- **PRO-042** Admin identity integration (`OD-52`): `AdminShellLayout` (`AdminShellSidebar`, `AdminShellMobileHeader`), `AdminOverviewPage` greeting (`Good <time>, <first word of fullName>`), and `/admin/sign-in` avatar read `getPublishedProfile()` (falling back to site title & initials when empty).
- **PRO-043** Overview integration (`ADM-041..044`): Profile slice calls `registerOverviewSource("profile", ...)` contributing checklist items (`Profile photo & bio added`, `Resume PDF uploaded`) and needs-attention reminders when incomplete.
- **PRO-044** SEO integration: when `SiteSettings.description` (`metaDescription`) is empty, `buildMetadata()` falls back to the published `profile.bio` as noted by `SET-035`'s `"Leave empty to use your hero bio."`; with no published profile only the site description is used.
- **PRO-045** Accessibility & keyboard parity: all form controls have `<label>` + `aria-describedby` helpers/errors, social reorder works via keyboard (`ArrowUp`/`ArrowDown` move buttons or accessible dnd-kit/custom instructions with `aria-live` announcement), sliders expose proper ARIA `valuetext`, cover picker traps focus & restores focus on close, `axe-core` clean across Light and Dark on `/admin/profile`, `/admin/profile` cover dialog, and `/` Hero at 1440 and 390.

