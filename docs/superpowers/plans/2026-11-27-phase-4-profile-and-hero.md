# Phase 4: Profile & Hero Implementation Plan

**Goal:** Deliver `PRO` (Profile & Hero) end-to-end: Postgres single-row `profile` schema with draft/publish workflow and optimistic locking, `sharp` WebP avatar variants and PDF resume verification on R2, custom `next/image` R2 loader, all 64 React Bits cover backgrounds (`next/dynamic` `ssr: false` + Customize modal), `/admin/profile` two-column editor + live Hero/Search previews + SaveBar/MobileActionBar, public responsive Hero (`54:3706`, `2019:923`, `65:2584`, `65:688`), and integration with Admin shell identity, Overview completeness, and SEO bio fallback.

**Specs:** `docs/features/profile/spec.md` (`PRO-001`..`PRO-045`), `docs/features/cover-backgrounds/install-notes.md`, `docs/figma-issues.md` (`OD-82`..`OD-89`).

## Tasks

1. **Dependencies & Tooling Setup**
   - Install `sharp`, register `@react-bits` in `components.json`, install all 64 React Bits cover background sources into `src/features/cover-backgrounds/vendor/` (`// @ts-nocheck`) plus required `ogl`/`three`/`vgpu`, and configure ESLint + Prettier ignores for third-party vendor files.
2. **Database Schema, Migration & Seed (`PRO-001`, `PRO-002`)**
   - Add `src/server/db/schema/profile.ts` (single-row `profile` table with `id = 1` check, published columns, nullable `draft` JSONB, `version`, timestamps), register `cacheTags.profile` (`"profile"`), export in schema index, generate Drizzle migration (`pnpm db:generate`), apply to Neon test branch (`pnpm db:migrate:test`), and extend `seed.ts` with idempotent default profile row.
3. **Storage & Media Processing Pipeline (`PRO-010`..`PRO-014`, `PRO-016`)**
   - Extend `adminStorageRoutes` presign schema to support `application/pdf` alongside images (plus SVG still rejected); build `src/features/profile/server/media.ts` (magic-bytes signature checks, 10 MB size guard, `sharp` 128/256/512 square WebP variant generation written back to R2, cleanup on invalid magic bytes) and `src/shared/lib/r2-image-loader.ts`.
4. **Profile Domain Schemas, Service, Cache & Hono API (`PRO-002`..`PRO-008`, `PRO-015`, `PRO-016`)**
   - Zod schemas (`schemas/profile.ts`), server queries/service (`readAdminProfile`, `getPublishedProfile`, `saveProfileDraft`, `publishProfile`, `discardProfileDraft`, `registerCurrentRoleProvider`), Hono routes (`GET/PUT /api/admin/profile`, `/draft`, `POST /publish`, `POST /discard`, `POST /media/process`, `GET /api/profile/public`), mounted in `src/server/app.ts` (passing `[AUTH-007]` route-table check). DB integration tests covering draft isolation, 409 version conflict, cache tag revalidation, and media fake roundtrip.
5. **Cover Backgrounds Registry & Picker UI (`PRO-030`..`PRO-035`)**
   - Metadata registry of all 64 backgrounds (`Lines & waves` 16, `Light & rays` 16, `Particles` 8, `Grids` 7, `Liquid` 10, `Retro` 7 + interactive flag & default palette props), dynamic client canvas wrapper (`CoverBackgroundCanvas` with `useBrandColors`, `speed`, `intensity`, `pauseOffscreen` `IntersectionObserver`, `prefers-reduced-motion`, ErrorBoundary gradient fallback), desktop Dialog (`135:5256`) and mobile full-height sheet/view (`135:6425`) + customize drawer.
6. **Admin Profile Editor Page (`PRO-020`..`PRO-027`, `PRO-045`)**
   - Server page `src/app/(admin)/admin/(shell)/profile/page.tsx` + `ProfileEditor` client island: Identity card (Avatar upload/remove + min 400×400 check, Cover background selector + Customize/Change buttons, Full name, Location, Headline w/ `/48` counter, Hero tagline, Status badge preview & toggles), Bio card (`/280` counter), Buttons & links card (CTAs, Resume PDF row w/ Preview/Replace, `@dnd-kit`/accessible keyboard-reorderable Social links + Add link dialog), sticky Hero Preview + Google Search Preview cards updating live, SaveBar + MobileActionBar + unsaved-changes guard + 409/offline/error states.
7. **Public Hero & Platform Integrations (`PRO-040`..`PRO-044`)**
   - Build responsive `HeroSection` matching `54:3706` (1920), `2019:923` (1440), `65:2584` (768), `65:688` (390) with 28px side stripes, `StickyNavbar` reveal trigger after hero leaves viewport, and mount on `/`. Wire published profile name & avatar into `AdminShellSidebar`, `AdminShellMobileHeader`, Overview greeting, Sign-in page (`OD-52`), `registerOverviewSource("profile", ...)`, and SEO metadata bio fallback (`SET-035`).
8. **Verification & Documentation**
   - Unit/component (`*.test.ts`/`*.test.tsx`), DB integration (`*.db.test.ts`), E2E (`e2e/profile/hero.spec.ts`, `e2e/admin/profile.spec.ts` covering desktop 1440 + mobile 390 + Light/Dark/accent + axe), `pnpm verify`, and update docs (`docs/architecture.md`, `docs/deployment.md`, `docs/features/profile/spec.md` Delivered & `Status: done`).

