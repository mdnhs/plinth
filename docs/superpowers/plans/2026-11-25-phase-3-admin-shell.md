# Phase 3: Admin Shell Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver the owner's admin shell and its in-scope screens, pixel-exact to Figma at 1440 and 390: sign-in and 2-step, shell (sidebar, topbar, mobile bars, save bar, unsaved-changes guard), Overview, Sections & layout, Settings (General, SEO & sharing, Account & security, Storage), the admin SEO page, mobile Overview and Site, and States & feedback.

**Architecture:** An `(admin)` route group with its own root layout (cookie-theme override, `noindex`, Toaster, TooltipProvider). Server components load data through feature `index.ts` services; client islands only for forms, drag-reorder, the save bar and the Zustand unsaved-changes store. Every mutation goes through the Phase 2 Hono API (owner guard, origin check, rate limit, `commitAndRevalidate`). UI is composed from the Phase 1 design system (`src/shared/ui`) plus new admin components built from the Figma admin nodes, each with a strict layer (`*.figma.ts` expectations) and a visual layer (Figma baselines) like Phase 1.

**Tech Stack:** Next.js 16.4 (cacheComponents), Hono, Better Auth client for sign-in, Zustand, nuqs where URL state applies, `@dnd-kit` (or the best-supported accessible drag library: verify in Task 7) for reorder, Vitest, Playwright, vitest-axe, pnpm.

**Specs (binding, with numbered cases):** `docs/features/admin-shell/spec.md` (ADM), `docs/features/auth/spec.md` (AUTH-020..042), `docs/features/site-settings/spec.md` (SET-020..049), `docs/features/sections/spec.md` (SEC), `docs/features/seo/spec.md` (SEO-020..031). Design spec: `docs/superpowers/specs/2026-11-24-plinth-platform-design.md`. Figma: `docs/figma-design/nodes/09-admin-panel.md`; access and test-infra rules: `docs/features/design-system/component-guide.md` (hosted MCP when the local one is rate limited; `pnpm figma:node`, `pnpm figma:baselines`).

## Global Constraints

- pnpm only. Only four deployment env vars. Env only via `src/server/env.ts`.
- Pages use Next file routing; every `/api/*` route is Hono. Server component by default; a client component needs a one-line `// client:` reason. Features import each other only through `index.ts`; `shared` never imports `features`, `server` or `app`; test-only helpers only through `src/features/*/testing.ts`.
- UI must equal Figma exactly (read `docs/figma-design/README.md`; search `docs/figma-design/nodes/` with grep; never read those files whole). A needed node missing from Figma: do not invent UI, log an owner question in `docs/figma-issues.md` and apply the default the spec proposes.
- Never hardcode user-visible content that belongs to the owner's data; Figma sample names ("Alex Rivera") exist only in seed/gallery data. UI chrome copy (labels, helper texts) comes from the specs.
- DB suites run only against the Neon **test** branch (pre-migrated and marked via `pnpm db:migrate:test`), serially, never two agents' DB/e2e runs at once; never against production. New migrations are generated with `pnpm db:generate`, applied to the test branch only; production migration is the owner's approval step at deploy.
- Theme: admin uses its own root layout; cookie override allowed there (SET-011); mode/accent otherwise from saved site settings (ADM-002).
- Every case needs a test named `[ADM-010] ...`; `pnpm check:spec-coverage` must stay green; a UI task also updates the Figma baseline manifest. Light, Dark and one non-green accent for visual tests; 1440 for desktop, 390 for mobile.
- Docs English. Do not read `.next` or `node_modules`. Commit locally only (Conventional Commits, end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` for opus, `Claude Sonnet 5.5` for sonnet). Never push, merge or deploy.
- Per task check list: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm check:spec-coverage`, task's Playwright specs, `pnpm build` when layouts/config change; phase gate runs `pnpm verify` and `pnpm e2e`.

## Rulings carried in from the specs (owner questions OD-49..OD-81)

The spec writer logged 33 owner questions, each with a proposed default. **All defaults apply for now** (rulings, revisable by the owner; the ledger lists the ones that cost rework if the owner decides otherwise: OD-52 owner name/avatar source, OD-54 admin breakpoint `lg`, OD-65 two-step toggle cannot disable TOTP, OD-69 description limit 160, OD-75/76 section types and per-section copy UI). The ADM-002 admin theme rule is `getAdminTheme()`: cookie if present, else saved site theme.

## Review Focus

1. Signed-out, expired-session and two-step-pending visitors reaching any `/admin/*` page or admin API: always redirected or 401, never rendering protected data. (Tasks 1, 3)
2. Unsaved edits lost silently: navigation, reload and tab close while dirty; 409 `version_conflict` on a stale form must keep the user's edits and offer reload. (Tasks 1, 2, 6, 8)
3. The Storage secret field: write-only, never in HTML/props/state/logs, correct "re-enter" state after rotation; Test connection never leaks credentials; storage not configured shows a clear state. (Task 8)
4. Section layout save that succeeds in the DB but fails revalidation or loses a race between two tabs; drag-reorder operable by keyboard and screen reader. (Tasks 5, 7)
5. Admin pages rendering with an empty database (no content features yet) without crashing or fake numbers. (Tasks 4, 5, 10)

---

### Task 1: Admin foundation: route group, guard, theme, feedback plumbing (ADM-001..008, 060, 063..065, 070..072)

**Files:** Create `src/app/(admin)/layout.tsx` (own root layout), `src/app/(admin)/admin/(shell)/layout.tsx` placeholder shell slot, `src/app/(admin)/admin/(auth)/layout.tsx` (no shell), `src/features/admin-shell/{index.ts,server/{guard.ts,admin-theme.ts},store/unsaved-changes.ts,components/{skip-link,offline-banner,admin-toaster}.tsx,__tests__/*}`, `src/server/theme.ts` (add `getAdminTheme`), `src/proxy.ts` if needed for redirects; tests `e2e/admin/foundation.spec.ts`.

**Interfaces:**
- Produces: `getAdminSession(): Promise<{ state: "signed_out" } | { state: "two_factor_pending" } | { state: "owner"; owner: Owner }>` (server, reads Better Auth session + two-factor cookie; no data fetched before the guard); `requireAdminPage(next: string)` (redirects per ADM-004..006, `next` validated same-origin path); `getAdminTheme()`; Zustand `useUnsavedChanges` with `register(id, { dirtyCount })`, `unregister(id)`, `dirtyTotal` selector, `confirmLeave(): Promise<boolean>`; `apiErrorToFieldErrors(response)` mapping 400 `validation_failed` issues to `{ [path]: message }`; client fetch helper `adminFetch` that turns 401 into redirect to `/admin/sign-in?reason=expired` (ADM-007) and 409 `version_conflict` into a typed `VersionConflict` result (ADM-065).
- Consumes: Phase 2 `auth`, `requireOwner` semantics, `getSiteSettings`.

- [ ] **Step 1:** Failing tests `[ADM-001]`..`[ADM-008]`, `[ADM-060]`, `[ADM-063]`..`[ADM-065]`, `[ADM-070]`, `[ADM-071]`, `[ADM-072]` (unit: guard states, `next` validation rejects `//evil` and absolute URLs, store behaviour, error mapping, 409 and 401 handling; e2e against the production webServer on the test branch: signed-out `/admin` redirects to `/admin/sign-in?next=...`, two-step-pending goes to `/admin/sign-in/code`, signed-in user visiting sign-in is redirected, response has `X-Robots-Tag: noindex`, skip link is first focusable and moves focus to `<main>`; `getAdminTheme` cookie vs saved theme).
- [ ] **Step 2:** RED, then implement. Mount Toaster and TooltipProvider once in the admin root layout (component guide hand-off note). Protect via server-side guard in the layout AND in each page's data loader (no data before the guard).
- [ ] **Step 3:** GREEN; lint, typecheck, `pnpm build`; docs: `docs/architecture.md` (admin route group, guard, theme precedence).
- [ ] **Step 4:** Commit `feat(admin): admin route group, session guard, theme and feedback plumbing`.

### Task 2: Desktop shell components (ADM-010..015, 035..038)

**Files:** Create `src/shared/ui/admin/{nav-item,sidebar,topbar,save-bar}/*` (Figma-exact, props only, no data), `src/features/admin-shell/components/{admin-sidebar,admin-topbar,admin-save-bar,leave-dialog}.tsx` (wiring), gallery entries under `src/app/(dev)/dev/components/entries/admin-*.tsx`, `*.figma.ts` expectations, `e2e/design-system/admin-{nav-item,sidebar,topbar,save-bar}.spec.ts`, baselines via `pnpm figma:baselines`.

**Interfaces:**
- Produces: `NavItem` (`label`, `icon`, `href`, `active?`, `badge?`, `disabled?` for not-yet-built slices ADM-012), `Sidebar` (groups, header, footer with sign-out), `Topbar` (breadcrumb, search affordance per OD-49 default, "View site"), `SaveBar` (`state: "dirty" | "saving" | "saved"`, `dirtyCount`, `onDiscard`, `onSave`), the "Leave without saving?" dialog (node `100:5374`) wired to the unsaved-changes store (`confirmLeave`).
- Consumes: Task 1 store; Phase 1 `Button`, `Icon`, `Avatar`, `Dialog`, `Switch`.

- [ ] **Step 1:** For each component read the Figma node (`pnpm figma:node <id>` or hosted MCP), extract exact values into `*.figma.ts`, write failing strict and visual tests for all variants/states (Default, Hover, Active, Focus, Dirty/Saving/Saved) in Light, Dark and one non-green accent, plus `[ADM-036]`..`[ADM-038]` behaviours (in-app nav while dirty opens the dialog, `beforeunload` registered only while dirty, Escape/Stay keep edits).
- [ ] **Step 2:** RED, implement from Figma values (tokens, ring-focus, forced-colors `focus-forced`), build gallery entries, GREEN with calibrated budgets (follow `docs/testing.md`), axe clean.
- [ ] **Step 3:** Wire the shell layout `(shell)/layout.tsx`: sidebar + topbar + content, sticky/scroll behaviour (ADM-015), sign-out (AUTH-029) calling Better Auth; nav items for unbuilt slices render disabled per ADM-012.
- [ ] **Step 4:** Check list; commit `feat(admin): desktop shell components and unsaved-changes dialog`.

### Task 3: Sign-in and 2-step UI (AUTH-020..031)

**Files:** Create `src/app/(admin)/admin/(auth)/sign-in/{page.tsx}`, `sign-in/code/page.tsx`, `src/features/auth/components/{sign-in-form,code-form,recovery-code-form}.tsx` (client islands with reason comments), `src/features/auth/client/auth-client.ts` (Better Auth client configured for twoFactor), Figma-exact tests and baselines for `101:4707`, `101:4764` at 1440 and 390; e2e `e2e/admin/sign-in.spec.ts`.

**Interfaces:** Consumes the Phase 2 endpoints `POST /api/auth/sign-in/email`, `/api/auth/two-factor/verify-totp`, `/verify-backup-code`, `POST /api/auth/sign-out`; produces nothing new server-side. Messages exactly as the spec (generic wrong-credentials error; 429 shows retry hint from `retry-after`; wrong code clears boxes; `reason=expired` notice).

- [ ] **Step 1:** Failing tests `[AUTH-020]`..`[AUTH-031]`: component tests (validation on blur, generic error, code box paste/auto-advance/backspace behaviour per OD-64 default), e2e through the real API with the Task-test owner helper (`@/features/auth/testing`): full sign-in with TOTP, wrong password, wrong code, 429, recovery code path, expired reason, sign out; Figma strict and visual layers; axe.
- [ ] **Step 2:** RED, implement (inputs use the Phase 1 `Input`, `Button`), GREEN, check list.
- [ ] **Step 3:** Commit `feat(auth): sign-in and two-step code screens`.

### Task 4: Mobile shell components (ADM-020..024)

**Files:** Create `src/shared/ui/admin/{mobile-app-bar,mobile-tab-bar,mobile-action-bar}/*`, gallery entries, `*.figma.ts`, specs and baselines for `107:4776` (Root, Detail), `107:4909` (Overview, Content, Inbox, Site), `107:4960` (Dirty, Saved); wiring in the shell layout below the admin breakpoint (OD-54 default `lg`), safe-area insets (follow the Phase 1 BackToTop/Toaster pattern), 44x44 touch targets, mobile sign-out entry per OD-55 default.

- [ ] **Step 1:** Failing strict + visual + behaviour tests (tab bar active state follows route; action bar mirrors SaveBar via the same store; layout switches at the breakpoint without hydration flicker: the shell must not render both trees at once visibly: use CSS breakpoints, not JS width detection).
- [ ] **Step 2:** RED, implement, GREEN, axe, check list; commit `feat(admin): mobile app bar, tab bar and action bar`.

### Task 5: Sections data layer (SEC-001..003, 035..038)

**Files:** Create `src/server/db/schema/homepage-layout.ts` (+ migration via `pnpm db:generate`, apply to the TEST branch only), `src/features/sections/{index.ts,schemas/layout.ts,server/{queries.ts,service.ts},api/sections-routes.ts,__tests__/*}`, extend `src/server/db/seed.ts` with the default layout, `cacheTags.homepageLayout`.

**Interfaces:**
- Produces: `SECTION_TYPES` (fixed list in code per SEC-001), `layoutSchema` (Zod: every type exactly once, `enabled` boolean, optional per-section `title`/`intro` strings with limits, `version`), `getHomepageLayout()` (cached `'use cache'` read tagged `homepage-layout`, defaults when the row is missing, thin wrapper over uncached `readHomepageLayout(db)` as in Phase 2), `updateHomepageLayout({ sections, version })` (single conditional UPDATE, `VersionConflictError`, `commitAndRevalidate([cacheTags.homepageLayout])`), routes `GET|PUT /api/admin/sections` behind `requireOwner`.

- [ ] **Step 1:** Failing tests `[SEC-001]`..`[SEC-003]`, `[SEC-035]`..`[SEC-038]` incl. Review Focus 4: stale version 409, parallel PUT one winner, revalidation failure 500 after the write, unknown/duplicate/missing types 400, 401 without session, default layout when missing, route-table test still green.
- [ ] **Step 2:** RED, implement (`*.db.test.ts` on the test branch), GREEN, check list, docs (migration list in `docs/deployment.md`).
- [ ] **Step 3:** Commit `feat(sections): homepage layout schema, service and API`.

### Task 6: Sections & layout screen (SEC-010..025, 030..032, 045, 046; ADM-031, 033, 034)

**Files:** Create `src/app/(admin)/admin/(shell)/sections/page.tsx`, `site/page.tsx` (mobile Site screen `109:5316`), `content/page.tsx` (Content tab stub ADM-033), `src/features/sections/components/{section-list,section-row,layout-preview-panel}.tsx` (client island for the list), tests and baselines for `91:1178` and `109:5316`.

**Interfaces:** Uses `@dnd-kit/core`+`sortable` (or alternative chosen after a short written comparison in the report: accessibility keyboard sensors, SSR safety, bundle size; ruling in ledger) with the keyboard model of SEC-022 and live-region announcements; optimistic UI with revert on failure (SEC-024); toggles autosave via `PUT /api/admin/sections` (SEC-023) with the unsaved/saved indicator ("Saved automatically").

- [ ] **Step 1:** Failing tests: strict + visual (Light/Dark/accent at 1440; 390 for Site), reorder by pointer and keyboard, toggle, revert on 500, 409 reload flow, empty-database render (Review Focus 5), live-region announcements, axe.
- [ ] **Step 2:** RED, implement, GREEN, check list; commit `feat(admin): sections and layout screen, mobile site and content tab`.

### Task 7: Settings page frame and General (SET-020..026, 030..032, 047..049) + schema columns

**Files:** Migration adding `site_settings.contact_email` (and the other columns the specs list for this card), schema/Zod updates in `src/features/site-settings`, `src/app/(admin)/admin/(shell)/settings/page.tsx`, `src/features/site-settings/components/{settings-nav,settings-card,general-card}.tsx`, tests and baselines for `99:3409` (frame + General).

- [ ] **Step 1:** Failing tests: migration/schema (db), PATCH accepts and validates `contactEmail`, card dirty registration, per-card save states (Saving, success toast, 409 keeps edits and offers reload, 400 field errors), anchor sub-nav, Figma layers at 1440/390, axe.
- [ ] **Step 2:** RED, implement, GREEN, check list, commit `feat(admin): settings page and general card`.

### Task 8: Storage card (SET-040..046) incl. Review Focus 3

**Files:** `src/features/site-settings/components/storage-card.tsx` (client island), small additions to the secrets/storage API only where the spec lists them (status fields `storage_last_test_*` via migration if required), tests and baselines for `2092:16773`.

- [ ] **Step 1:** Failing tests: secret field never rendered with a value (assert on HTML, props, store and network payloads), write-only replace flow, re-enter state after a tampered secret, Test connection results (ok, bad credentials, bucket not found, network, not configured) with the Phase 2 fake driver, CORS rule display and copy, Save order (settings PATCH then secret PUT, partial failure handling and no half-saved state), Figma layers, axe.
- [ ] **Step 2:** RED, implement, GREEN; commit `feat(admin): storage settings card`.

### Task 9: Account & security card (AUTH-035..042)

**Files:** `src/features/auth/{api/account-routes.ts,server/sessions.ts,components/{account-card,change-password-dialog,sessions-list}.tsx}`, `LIMITED_PATHS` gets `change-password`, tests and baselines for the Account & security card in `99:3409`.

**Interfaces:** `GET /api/admin/account` (email, password-changed time), `GET /api/admin/sessions`, `DELETE /api/admin/sessions/:id` (cannot delete the current session without sign-out semantics, spec AUTH-038), change password via Better Auth `change-password` with `revokeOtherSessions` (verify option names in the Better Auth docs); two-step toggle per OD-65 default (informational, TOTP stays mandatory).

- [ ] **Step 1:** Failing tests incl. rate limit on change-password, other sessions revoked, current device flagged, 401s, Figma layers, axe.
- [ ] **Step 2:** RED, implement, GREEN; commit `feat(auth): account and security card with sessions`.

### Task 10: SEO & sharing card and the admin SEO page (SET-035..038; SEO-020..031)

**Files:** migrations for the `site_settings` SEO columns the specs list, `src/features/seo/{server/rules.ts,server/check.ts,api/seo-routes.ts,components/*}`, `src/features/site-settings/components/seo-card.tsx`, `src/app/(admin)/admin/(shell)/seo/page.tsx`, tests and baselines for `2088:16351` and the SEO & sharing card; the OG share-image upload follows OD-70's default (disabled with the documented reason until the media slice, or presign flow if the spec says so: follow the spec).

- [ ] **Step 1:** Failing tests: each SEO rule (data that exists only, OD-79), score formula, `POST /api/admin/seo/check` stores and returns the result, 401s, indexing-off confirmation dialog, `buildMetadata` uses the new meta title/title template fields (SEO-001 regression), empty database render, Figma layers, axe.
- [ ] **Step 2:** RED, implement, GREEN; commit `feat(admin): seo and sharing card and admin seo page`.

### Task 11: Overview (ADM-040..050) and States & feedback (ADM-061, 062, 064)

**Files:** `src/features/admin-shell/{server/overview-registry.ts,components/*}`, `src/app/(admin)/admin/(shell)/page.tsx`, tests and baselines for `2062:7232`, `2062:12568` and the States & feedback patterns (`101:4462`: empty, loading, offline banner, error).

**Interfaces:** `registerOverviewSource({ id, stats?, attention?, activity?, checklist? })` registry that later slices fill; Phase 3 ships the zero states exactly as ADM-042 (no invented numbers); greeting name/time per OD-53 default; the profile-completeness card per OD-59 default.

- [ ] **Step 1:** Failing tests: zero state, registry merges sources and tolerates one failing source (allSettled), loading skeletons, offline banner, mobile summary line, Figma layers, axe, no fake data anywhere (assert text).
- [ ] **Step 2:** RED, implement, GREEN; commit `feat(admin): overview and states`.

### Task 12: Phase gate

- [ ] **Step 1:** Every ADM, SEC and Phase 3 AUTH/SET/SEO case has a passing test (`pnpm check:spec-coverage` with the Phase 3 `Delivered:` lines; set specs `Status: done` only where fully delivered, others keep honest 'Remaining' lists).
- [ ] **Step 2:** `pnpm verify`, `pnpm e2e`, `design-system` and admin Playwright projects three times in a row (flake check); axe clean on every admin page in Light and Dark; update `docs/testing.md`, `docs/architecture.md`, `docs/deployment.md` (migration list), `docs/figma-issues.md` summary.
- [ ] **Step 3:** Local exit proof on the TEST branch: create owner, sign in with TOTP in a real browser flow (Playwright), change a setting and a section toggle and see the public page react.
- [ ] **Step 4:** Final whole-branch review (fresh most-capable reviewer) with this plan's Review Focus; one fix wave test-first; collect Rulings and deferred minors for the owner.
- [ ] **Step 5:** Report to the owner (Bangla). Merge and the single phase-end Vercel preview only when the owner asks; production migrations 0004+ only with the owner's approval.

---

## Self-review (spec coverage)

- ADM-001..008, 060, 063..065, 070..072 Task 1; ADM-010..015, 035..038 Task 2; ADM-020..024 Task 4; ADM-030..034 Tasks 4 and 6; ADM-040..050, 061, 062, 064 Task 11; ADM-073 each UI task + gate.
- AUTH-020..031 Task 3; AUTH-035..042 Task 9.
- SET-020..026, 030..032, 047..049 Task 7; SET-040..046 Task 8; SET-035..038 Task 10.
- SEC-001..003, 035..038 Task 5; SEC-010..046 Task 6.
- SEO-020..031 Task 10.
- Names kept consistent: `getAdminSession`, `requireAdminPage`, `getAdminTheme`, `useUnsavedChanges`, `adminFetch`, `getHomepageLayout`, `updateHomepageLayout`, `registerOverviewSource`.
- Known risks: Figma values for 33 unanswered owner questions (defaults applied, ledger tracks rework risk); drag-and-drop library choice (Task 6); visual budget tuning per new component (macOS-measured, re-measure on Linux CI); admin mobile/desktop switch must be CSS-driven; production migrations for 0004+ need the owner's approval.
