# Phase 2: Platform Core Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the server foundation every feature slice needs: Hono contract and middleware, database base schema and seed, encrypted secrets, Postgres rate limiting, Better Auth with TOTP, site settings with a database-driven theme and cacheable public layout, SEO infrastructure, and the R2 storage driver. No UI (admin screens are Phase 3).

**Architecture:** One Hono app (`src/server/app.ts`) composes middleware (request id, error contract, coarse limiter) and sub-apps (`auth`, `settings`, `storage`, health). Domain code lives in features (`src/features/auth`, `site-settings`, `seo`, `storage`) with a public `index.ts`; cross-cutting plumbing stays in `src/server`. Reads are cached with tags; writes go through `commitAndRevalidate`. Public layout reads the database theme through a cached read; dev gallery and admin use their own root layout with the cookie override.

**Tech Stack:** Next.js 16.4 (cacheComponents), Hono, Better Auth (twoFactor plugin, Drizzle adapter), Drizzle + `pg` on Neon, Zod 4, Vitest, Playwright, `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`, pnpm.

**Spec:** `docs/superpowers/specs/2026-11-24-plinth-platform-design.md` (sections 7, 8, 8b, 10, 12, 13, 17b). Feature specs written for this phase: `docs/features/platform/spec.md` (PLT), `auth/spec.md` (AUTH), `site-settings/spec.md` (SET), `seo/spec.md` (SEO), `storage/spec.md` (MED driver). Test names use `[CASE-ID] ...`.

## Global Constraints

- pnpm only. Only four deployment env vars: `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `NEXT_PUBLIC_SITE_URL`, `DATABASE_URL`; everything else is in the database. Read env only through `src/server/env.ts`.
- Pages use Next file routing; every `/api/*` route is Hono, mounted by `src/app/api/[[...route]]/route.ts`. Route handlers cannot export `runtime`/`dynamic` (Next 16 cacheComponents).
- Server component by default; a client component needs a one-line `// client:` reason.
- Features import each other only through `index.ts`; `shared` never imports `features`, `server` or `app` (ESLint boundaries). `server` may import `shared` and feature `index.ts` files.
- Secrets in the database are AES-256-GCM encrypted and write-only through the API. Never print secret values in logs, tests, reports.
- Test database is the Neon `test` branch via `.env.test` (git-ignored; readable by the agent, never printed). Production branch is never touched by tests.
- Never hardcode user-visible content; sample or default content lives only in `src/server/db/seed.ts`.
- Docs in English. Do not read `.next`, `node_modules` or build/test output. Commit locally only (Conventional Commits, end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`); never push, merge or deploy.
- Check list per task: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm check:spec-coverage`, relevant Playwright/API tests, `pnpm build` for tasks touching Next config or layouts. Phase gate runs `pnpm verify` and `pnpm e2e`.
- Verify library APIs against current docs before use (Better Auth, Next 16 cache APIs `cacheTag`, `revalidateTag`, `updateTag`, `ImageResponse`, drizzle-kit); do not code from memory. Better Auth docs: `https://www.better-auth.com/llms.txt` (Markdown pages); Next docs: append `.md`-style fetch via `curl -sL https://nextjs.org/docs/...`.

## Review Focus

1. Admin save succeeds in the database but revalidation fails (public page stale): the API must not report success; test reads the public page after a save. (Task 6, 7)
2. Two admin tabs editing settings: the later save is rejected with 409 `version_conflict`. (Task 7)
3. Storage not configured or wrong credentials while an editor requests a presigned upload: clear 409/`ok:false`, no crash, nothing half-saved. (Task 9)
4. Brute force on sign-in and TOTP: limits hold under parallel requests and also reject correct codes once exhausted. (Task 3, 4)
5. A public request carrying `plinth-mode`/`plinth-accent` cookies, or a spoofed `x-request-id`/`x-forwarded-for`, must not change public output or bypass limits. (Task 1, 7)

---

### Task 1: Hono contract and middleware (PLT-001..005)

**Files:**
- Create: `src/server/middleware/request-id.ts`, `error-handler.ts`, `rate-limit-memory.ts`, `validate.ts`, `index.ts`; tests next to each.
- Modify: `src/server/app.ts`, `src/server/app.test.ts`.

**Interfaces:**
- Produces: `requestId(): MiddlewareHandler` (sets `c.set("requestId", string)` and the `x-request-id` header); `apiError(c, status, code, message, extra?)`; `errorHandler: ErrorHandler`, `notFoundHandler: NotFoundHandler`; `memoryRateLimit({ limit, windowSeconds, exempt?: string[] }): MiddlewareHandler`; `clientKey(c): string`; `zValidator`-style helper `validate(target, schema)` returning 400 `validation_failed` with `issues`; typed `AppEnv = { Variables: { requestId: string; owner?: Owner } }`.
- Consumes: Hono, Zod.

- [ ] **Step 1:** Write failing tests named `[PLT-001]`..`[PLT-005]` (valid/invalid incoming id; 404/500/validation shapes with no stack leak; 121st request 429 with `retry-after`, health exempt; `x-forwarded-for` first address precedence; secret field names never echoed in validation issues).
- [ ] **Step 2:** Run `pnpm test src/server` and confirm they fail for the right reason.
- [ ] **Step 3:** Implement the middleware with the signatures above and compose them in `createApp()` (order: requestId, errorHandler via `onError`, memoryRateLimit on `/api/*`).
- [ ] **Step 4:** Run tests, lint, typecheck; they pass. Update `docs/architecture.md` (API contract section).
- [ ] **Step 5:** Commit `feat(server): hono request id, error contract, coarse rate limit`.

### Task 2: Database base, migrations, seed, test harness (PLT-010, PLT-011)

**Files:**
- Create: `src/server/db/schema/{site-settings,secret,rate-limit,index}.ts` (replace `schema.ts`), `src/server/db/seed.ts`, `src/server/db/test-helpers.ts`, `scripts/db-seed.ts` runner entry `pnpm db:seed`, migration SQL via `pnpm db:generate`.
- Modify: `drizzle.config.ts` (schema glob), `package.json` scripts (`db:seed`, `db:reset:test`), `docs/testing.md`.

**Interfaces:**
- Produces tables: `site_settings` (`id` smallint pk check `id = 1`, `mode` text check in light/dark/system, `accent` text check in five accents, `title`, `description`, `version` integer default 1, `storage_account_id`, `storage_bucket`, `storage_access_key_id`, `storage_public_base_url` all nullable text, `github_username` nullable, `updated_at`); `secret` (`key` text pk, `ciphertext` bytea, `iv` bytea, `salt` bytea, `updated_at`); `rate_limit` (`name` text, `key` text, `window_start` timestamptz, `count` integer, pk on name+key). Test helper `resetTestDb(): Promise<void>` (truncate app tables only, refuses unless `DATABASE_URL` host differs from production marker: guard reads `NODE_ENV === "test"`); `seed(db)` inserts the default settings row (title `Plinth`, description empty) idempotently (`ON CONFLICT DO NOTHING`).
- Better Auth tables are added in Task 5 from the Better Auth schema generator, same schema folder.

- [ ] **Step 1:** Failing tests `[PLT-010]` (migrate + seed twice; one settings row; constraint rejects `id = 2`) and `[PLT-011]` (`resetTestDb` throws outside test env; pooled client singleton).
- [ ] **Step 2:** Run against the test branch; confirm failure.
- [ ] **Step 3:** Define the schema, generate the migration, apply it to the `test` branch with `pnpm db:migrate` (using `.env.test`), implement seed and helpers.
- [ ] **Step 4:** Tests, lint, typecheck pass; document the migration workflow (generate, review SQL, migrate test, never auto-migrate production) in `docs/deployment.md`.
- [ ] **Step 5:** Commit `feat(db): base schema, seed and test harness`.

### Task 3: Secrets at rest and Postgres rate limiter (PLT-006..009, PLT-012..014)

**Files:**
- Create: `src/server/crypto/secrets.ts` (+test), `src/server/rate-limit/postgres.ts`, `budgets.ts` (+tests), `src/server/secrets-store.ts` (+test).

**Interfaces:**
- Produces: `encryptSecret(plain: string): Promise<{ ciphertext: Buffer; iv: Buffer; salt: Buffer }>`; `decryptSecret(record): Promise<string>` throwing `ReenterRequiredError`; `saveSecret(key, plain)`, `readSecret(key): Promise<string | null>` (null if missing, throws `ReenterRequiredError` if undecryptable), `secretStatus(): Promise<{ key; configured; updatedAt }[]>`, `deleteSecret(key)`; `rateLimit(name, key, { limit, windowSeconds }): Promise<{ ok: true } | { ok: false; retryAfterSeconds: number }>` via a single `INSERT ... ON CONFLICT DO UPDATE` statement; `budgets = { auth, totp, contact, upload }` constants.

- [ ] **Step 1:** Failing tests: `[PLT-012]` round trip and differing ciphertext; `[PLT-013]` tamper and wrong `BETTER_AUTH_SECRET` (pass the secret as a parameter in tests via an injectable key source) give `ReenterRequiredError`; `[PLT-014]` store status never exposes value or ciphertext; `[PLT-006]`..`[PLT-009]` (limit boundary, 20 parallel calls with limit 5 allow exactly 5, window rollover using an injectable clock, cleanup at most once per minute).
- [ ] **Step 2:** Run and confirm RED.
- [ ] **Step 3:** Implement. Key derivation HKDF-SHA256 from `getEnv().BETTER_AUTH_SECRET` with the per-record salt; Node `crypto` only.
- [ ] **Step 4:** Tests, lint, typecheck green.
- [ ] **Step 5:** Commit `feat(server): encrypted secrets and postgres rate limiter`.

### Task 4: Better Auth with TOTP and owner guard (AUTH-001..009)

**Files:**
- Create: `src/features/auth/{index.ts,server/auth.ts,server/require-owner.ts,api/auth-routes.ts,__tests__/*}`, Better Auth schema in `src/server/db/schema/auth.ts` plus a generated migration.
- Modify: `src/server/app.ts` (mount `/api/auth/*` via `auth.handler`, `requireOwner` helper export), `package.json` (`better-auth`), `docs/features/auth/spec.md` only if a case needs rewording (record in ledger).

**Interfaces:**
- Produces: `auth` (Better Auth instance: `emailAndPassword` with `disableSignUp: true`, `minPasswordLength: 12`, `twoFactor` plugin issuer from the site title default `Plinth`, `session.expiresIn` 30 days, `updateAge` 24 hours, cookie flags per AUTH-001, `rateLimit` using the database store with the `auth` and `totp` budgets); `requireOwner(): MiddlewareHandler` (401 `unauthorized` via `apiError`, sets `c.get("owner")`); `Owner = { id: string; email: string }`; `listAdminRoutes(app)` test helper that fails when a `/api/admin/*` route lacks `requireOwner`.
- Consumes: Task 1 `apiError`, Task 3 budgets (only if Better Auth's built-in limiter cannot take them: ruling goes in the ledger).

- [ ] **Step 1:** Read the Better Auth docs for `twoFactor`, `drizzle` adapter, `rateLimit` storage `database`, `disableSignUp`, origin/`trustedOrigins`; record the exact option names used in the task report.
- [ ] **Step 2:** Failing integration tests (Hono `app.request` against the test database) named `[AUTH-002]`..`[AUTH-009]`: sign-up blocked; password-only sign-in returns a two-factor challenge and no session cookie; correct TOTP (generate with the Better Auth client or `otplib`-compatible helper) creates the session; backup code works once; 6th failure 429 even with a correct code; wrong email vs wrong password identical status and body; admin route table guard; session expiry config and sign-out invalidation; foreign `Origin` rejected.
- [ ] **Step 3:** Run, confirm RED.
- [ ] **Step 4:** Implement, generate and apply the auth migration to the test branch.
- [ ] **Step 5:** Tests, lint, typecheck, `pnpm build` green; commit `feat(auth): better auth with totp, owner guard and rate limits`.

### Task 5: Owner scripts and local sign-in proof (AUTH-010..013)

**Files:**
- Create: `scripts/owner-create.ts`, `scripts/owner-reset.ts`, `src/features/auth/server/owner-admin.ts` (shared logic, unit-testable: `createOwner({ email, password })`, `resetOwner({ password })`), tests; `GET /api/admin/me` route in `src/features/auth/api/admin-me.ts`.
- Modify: `package.json` (`owner:create`, `owner:reset` via `tsx`), `docs/deployment.md` (first owner setup, reset, TOTP enrolment, backup codes).

**Interfaces:**
- Produces: `createOwner(input): Promise<{ otpauthUri: string; backupCodes: string[] }>` (refuses when an owner exists, rejects password < 12 chars, never returns the password); `resetOwner(input): Promise<{ otpauthUri; backupCodes }>` (invalidates sessions; refuses when no owner); CLI wrappers print once and never echo the password.

- [ ] **Step 1:** Failing tests `[AUTH-010]`..`[AUTH-012]` on the service functions and CLI argument handling; `[AUTH-013]` end-to-end API test: create owner, sign in with email, password and a generated TOTP code, `GET /api/admin/me` returns 200; without the TOTP step 401.
- [ ] **Step 2:** Run, confirm RED.
- [ ] **Step 3:** Implement using Better Auth server API for password hashing and TOTP secret creation (no hand-rolled crypto); CLI uses `readline` with hidden input when flags are absent.
- [ ] **Step 4:** Tests green. Then run the real scripts once against the test branch (create, then reset) and paste redacted output in the report.
- [ ] **Step 5:** Commit `feat(auth): owner create and reset scripts, local sign-in proof`.

### Task 6: Cache helpers and revalidation (PLT-015, PLT-016)

**Files:**
- Create: `src/server/cache/{tags.ts,commit.ts,index.ts}` and tests.

**Interfaces:**
- Produces: `cacheTags = { siteSettings: "site-settings", ... }` (extended by later slices; helper `tagFor(kind, id)`); `commitAndRevalidate<T>(tags: string[], work: () => Promise<T>): Promise<T>` which runs `work`, then awaits revalidation of each tag using the Next 16 API verified in the docs (route handlers use `revalidateTag`; record the exact profile argument), and throws `RevalidateFailedError` when revalidation fails; Hono mapping turns it into 500 `revalidate_failed`.

- [ ] **Step 1:** Failing tests `[PLT-015]` (work runs once; tags revalidated after work; returns value) and `[PLT-016]` (revalidate throws, error mapped to `revalidate_failed`, work result already committed is reported in the message as "saved, refresh failed"). Mock only the Next cache function boundary.
- [ ] **Step 2:** RED, implement, GREEN; lint and typecheck.
- [ ] **Step 3:** Commit `feat(server): cache tag registry and commitAndRevalidate`.

### Task 7: Site settings service and API (SET-001..008, SET-012)

**Files:**
- Create: `src/features/site-settings/{index.ts,schemas/settings.ts,server/{queries.ts,service.ts},api/settings-routes.ts,__tests__/*}`.
- Modify: `src/server/app.ts` (mount routes), `docs/features/site-settings/spec.md` wording if needed.

**Interfaces:**
- Produces: `settingsSchema` (Zod) with `mode: "light" | "dark" | "system"`, `accent: "green" | "blue" | "violet" | "orange" | "rose"`; `getSiteSettings(): Promise<SiteSettings>` (cached with `'use cache'` + `cacheTag(cacheTags.siteSettings)`; default object when row missing); `updateSiteSettings(input: Partial<SettingsInput> & { version: number }): Promise<SiteSettings>` throwing `VersionConflictError` (409 `version_conflict`); routes `GET /api/settings/public`, `GET|PATCH /api/admin/settings`, `GET /api/admin/settings/secrets`, `PUT|DELETE /api/admin/settings/secrets/:key` with allow list `github.token`, `storage.r2.secretAccessKey`; `PublicSettings = { mode; accent; title; description }`.
- Consumes: Task 3 secrets store, Task 4 `requireOwner`, Task 6 `commitAndRevalidate`, Task 1 `validate`/`apiError`.

- [ ] **Step 1:** Failing tests `[SET-001]`..`[SET-008]`, `[SET-012]`: single row and defaults when missing; validation limits; stale version gives 409 and leaves data unchanged; two parallel PATCHes with the same version: exactly one wins; public GET returns only public fields with the cache header; admin routes 401 without a session; secret PUT/GET/DELETE never returns the value, unknown key 400; storage fields validated (https URL, bucket rules); after PATCH the cached read returns new data (Review Focus 1) and a forced revalidate failure gives 500 `revalidate_failed`.
- [ ] **Step 2:** RED, implement, GREEN; lint, typecheck.
- [ ] **Step 3:** Commit `feat(settings): site settings service, API, versioned updates, encrypted secrets`.

### Task 8: Database theme, cacheable public layout, dev/admin root layout (SET-009..011)

**Files:**
- Modify: `src/app/layout.tsx` (becomes the public root layout, moved into `src/app/(site)/layout.tsx` with `page.tsx`), create `src/app/(dev)/layout.tsx` as its own root layout (cookie override, existing `getRequestTheme`), `src/server/theme.ts` (split: `getPublicTheme()` cached from settings; `getRequestTheme()` stays cookie based for dev/admin), shared inline script component `src/shared/ui/theme-script.tsx` (client-free server component rendering an inline script), `src/proxy.ts` if matchers change, `docs/architecture.md` ("Theme on the server"), `scripts/check-prod-routes.mjs` expectations.
- Tests: `e2e/platform/theme.spec.ts`, unit tests for `getPublicTheme`.

**Interfaces:**
- Produces: `getPublicTheme(): Promise<Theme>` (reads `getSiteSettings()`; maps `system` to a no-class `<html>` plus the inline script `(prefers-color-scheme)` guard); public route group `(site)` with no `cookies()`/`headers()` call; `(dev)` group keeps `/dev/*` plus an `(admin)` group placeholder layout reserved for Phase 3.

- [ ] **Step 1:** Failing tests: `[SET-009]` (Playwright: seeded settings dark/violet gives `html.dark[data-accent=violet]` in the raw server HTML with JS disabled; `system` mode sets class before first paint using `emulateMedia` and no console errors or hydration warnings); `[SET-010]` (build output test via `scripts/check-prod-routes.mjs`: home route is prerendered static/partial shell, no dynamic server usage); `[SET-011]` (public request with `plinth-mode=dark` cookies and saved light theme returns light; `/dev/components` still honours the cookie); the existing `[DSN-007]` tests must still pass.
- [ ] **Step 2:** RED, implement the route group split, GREEN, then full `design-system` Playwright project once (layout moved: baselines must stay identical).
- [ ] **Step 3:** `pnpm build` and `pnpm verify` green; commit `feat(theme): database theme on cacheable public layout, cookie override only on dev and admin`.

### Task 9: Storage driver and storage API (MED-001..006)

**Files:**
- Create: `src/features/storage/{index.ts,server/{driver.ts,r2-driver.ts,fake-driver.ts,get-storage.ts,cors-rule.ts},api/storage-routes.ts,__tests__/*}`.
- Modify: `src/server/app.ts`, `package.json` (`@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`), `docs/features/storage/spec.md` if wording changes.

**Interfaces:**
- Produces: `StorageDriver` per MED-001; `StorageNotConfiguredError`; `getStorage(): Promise<StorageDriver>` (settings plus `readSecret("storage.r2.secretAccessKey")`); `createR2Driver(config)`; `createFakeStorage()` for tests; routes `POST /api/admin/storage/test`, `POST /api/admin/storage/presign` (body `{ contentType, size }` validated; returns `{ key, url, headers }`), `GET /api/admin/storage/cors-rule`; `StorageTestResult = { ok: true } | { ok: false; reason: "bad_credentials" | "bucket_not_found" | "network" }`.

- [ ] **Step 1:** Failing tests `[MED-001]`..`[MED-006]` using the fake driver for API behavior, and R2 driver unit tests against a stubbed S3 client (error mapping to reasons; presign URL contains the key and expiry). Not-configured and wrong-credentials cases must assert no secret appears in the response body or logs.
- [ ] **Step 2:** RED, implement, GREEN; the optional live test is `test.skipIf(!process.env.R2_LIVE_TEST)` and documented as manual.
- [ ] **Step 3:** Lint, typecheck; commit `feat(storage): r2 driver, presign and test endpoints`.

### Task 10: SEO infrastructure and security headers (SEO-001..008)

**Files:**
- Create: `src/features/seo/{index.ts,server/{metadata.ts,json-ld.ts,sitemap-registry.ts},__tests__/*}`, `src/app/sitemap.ts`, `src/app/robots.ts`, `src/app/opengraph-image.tsx` (default OG), `src/server/security-headers.ts`.
- Modify: `next.config.ts` (`headers()` using `securityHeaders`, noindex for `/admin` and `/api`), `docs/features/seo/spec.md` wording if needed.

**Interfaces:**
- Produces: `buildMetadata(input: { title?: string; description?: string; path: string; image?: string; type?: "website" | "article" }): Promise<Metadata>` (reads settings); `registerSitemapSource(fn: () => Promise<{ path: string; lastModified?: Date }[]>)`; `jsonLd(data: Record<string, unknown>): string` (escaped for a `<script type="application/ld+json">`); `securityHeaders(): { key: string; value: string }[]`.

- [ ] **Step 0 (CSP decision, from Task 8 review):** the public layout is a static `cacheLife("max")` shell, so a per-request nonce is impossible (it would make `/` dynamic and break SET-010). The `system`-mode theme script in `src/shared/ui/theme-script.tsx` is a constant: export its sha256 and allow it with `'sha256-...'` in `script-src`; Next also injects inline RSC flight scripts (`self.__next_f.push`), so decide and record a ruling on `script-src` (`'self'` + hash + `'unsafe-inline'` fallback, or Next's hash-based/`experimental` SRI option if available in 16.4: check the docs), with a test that the CSP header allows the theme script (no blocked-script console errors in a Playwright run in `system` mode).
- [ ] **Step 1:** Failing tests `[SEO-001]`..`[SEO-008]`: metadata unit tests with injected settings; `jsonLd` with `</script><script>alert(1)` stays inert; sitemap URLs absolute and include registered sources; robots content; OG image route returns 200 `image/png` with the right size; header test via built app or `next.config` unit test for presence and values; noindex header on `/admin/x` and `/api/health`.
- [ ] **Step 2:** RED, implement, GREEN; `pnpm build`.
- [ ] **Step 3:** Commit `feat(seo): metadata helper, sitemap, robots, default og image, security headers`.

### Task 11: Phase gate

- [ ] **Step 1:** Every PLT, AUTH, SET, SEO and MED case has a passing test; set the five specs to `**Status: done**` only if the whole feature is delivered, otherwise keep `in progress` and add a "Phase 2 scope delivered" list per spec (UI cases remain for Phase 3); `pnpm check:spec-coverage` and `pnpm verify` green.
- [ ] **Step 2:** `pnpm e2e` green (all projects), repeat the `design-system` project three times (layout move must not flake); update `docs/testing.md`, `docs/architecture.md`, `docs/deployment.md` (migrations, owner scripts, secrets, rate limits).
- [ ] **Step 3:** Prove the exit criterion locally: create owner on the local database, sign in over HTTP with a TOTP code, PATCH the theme, see the public page change; paste the (redacted) transcript in the report.
- [ ] **Step 4:** Final whole-branch review by a fresh most-capable reviewer using this plan's Review Focus; fix Critical and Important test-first in one pass; collect `Ruling:` lines and deferred minors for the owner.
- [ ] **Step 5:** Report to the owner (Bangla); merge to `main` and the single phase-end Vercel preview only when the owner asks. Phase 2 migrations must be applied to the production Neon branch only by the owner-approved deploy step.

---

## Self-review (spec coverage)

- PLT-001..005 Task 1; PLT-010, 011 Task 2; PLT-006..009, 012..014 Task 3; PLT-015, 016 Task 6; PLT-017 Task 5 docs.
- AUTH-001..009 Task 4; AUTH-010..013 Task 5.
- SET-001..008, 012 Task 7; SET-009..011 Task 8.
- SEO-001..008 Task 10. MED-001..006 Task 9.
- Names kept consistent: `apiError`, `requireOwner`, `commitAndRevalidate`, `cacheTags`, `getSiteSettings`, `updateSiteSettings`, `readSecret`, `saveSecret`, `rateLimit`, `getStorage`, `buildMetadata`, `getPublicTheme`.
- Known risks recorded: Better Auth option names must be verified from docs (Task 4 step 1); Next 16 `revalidateTag` profile argument (Task 6); moving the root layout can disturb the design-system baselines (Task 8 step 2); rate limit budgets need the Better Auth built-in limiter to accept custom windows (ruling in ledger if not).
