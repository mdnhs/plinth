# GitHub heatmap (GHB) implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development (recommended) or superpowers:executing-plans. Branch `feat/github` (cut from `feat/tech-stack` b3464df), worktree `plinth-github`. Commit only when the owner asks; no deploy until the phase ends.

**Goal:** Deliver the GitHub slice end to end: a server-side GitHub GraphQL client with a write-only encrypted token, a database snapshot of the contribution calendar refreshed daily and on every settings save, the admin GitHub card on `/admin/settings`, the home `github` section (ready, loading and error states at 1920, 1440, 768 and 390) and the hero's third proof stat, while `/` stays static and the token never leaves the server.

**Architecture:** the public page never calls GitHub. One single-row table `github_snapshot` holds the last good calendar plus the last attempt and error. `getGithubHome()` is a `"use cache"` read of that row and the username (tags `github` + `site-settings`, `cacheLife("max")`); every write that changes what it returns revalidates `github`. Refreshes happen only in server actions that are allowed to do network work: the owner's save and Test connection (Hono admin routes), a daily Vercel cron on a public, input-free, throttled route, and a throttled public Retry. The client talks only to the constant `https://api.github.com/graphql`. The username lives in the existing `site_settings.github_username`; the token in the existing secrets store under the already allow-listed key `github.token`.

**Tech Stack:** Next.js App Router (server components, `"use cache"`, `cacheTag`, `cacheLife`), Hono, Drizzle + Neon (test branch only), Zod, `server-only`, Vitest, Playwright, Tailwind v4.

**Spec:** `docs/features/github/spec.md` (`GHB-001`..`GHB-090`; each case names its test layers). Owner questions `OD-261`..`OD-276` (`docs/figma-issues.md`): build the current defaults.

**Read first:** `CLAUDE.md`, `docs/figma-design/README.md` (grep `docs/figma-design/nodes/`, never read those files whole; the home frames are components, so use the node ids in the spec's Figma table), `docs/testing.md`, `docs/architecture.md`, `docs/features/site-settings/spec.md` (SET-007, SET-024, SET-040..SET-046: the Storage card is the admin pattern), `docs/features/profile/spec.md` (PRO-046), `docs/features/experience/spec.md` (EXP-092) and `src/features/experience/server/registrations.ts` (hero stat pattern), `src/features/testimonials` (folder and barrel pattern), `src/features/messages` (the `contact` slot in `SettingsFrame`, the public budget keyed by a client HMAC), `src/server/secrets-store.ts`, `scripts/check-prod-routes.mjs`.

## Global constraints

- Test-first. Every test title carries exactly one case id (`[GHB-011] a login with a quote never reaches fetch`); never a range or list in a title, never an id on a test that does not assert it. A case is delivered only when every layer its spec line names asserts it; add it to the spec's `**Delivered:**` line only then, with one note per task.
- **No test reaches the network.** The client takes an injected `fetch` (`GithubDeps.fetch`, default `globalThis.fetch`); unit and db tests always inject one. e2e never stores a token through a path that refreshes: snapshots and the sentinel secret are written by the fixture on the test branch, and admin calls that would refresh are fulfilled in the browser with `page.route`. A test helper fails any test whose injected fetch sees a host other than `api.github.com`.
- The token: written only by `saveSecret("github.token", …)`, read only by `readSecret` inside `server/refresh.ts`; never returned, logged, put in an error, stored outside the `secret` table, or sent to the browser. Modules that touch it start with `import "server-only"`. Sentinel-token tests per GHB-020 and GHB-021.
- The owner's `gh` CLI token is never used, copied or read by any task, script or test. Nobody reads `.env.local`.
- Only the four env vars. No `CRON_SECRET`, no `GITHUB_TOKEN`, no new variable of any kind (OD-264).
- Fixed host: `GITHUB_GRAPHQL_URL = "https://api.github.com/graphql"` is the only URL the feature fetches; no function takes a URL, host or path; `redirect: "error"`; 10 s timeout; 1 MB body cap. The username is validated with the existing `githubUsername` rule and sent only as the `$login` variable of a constant query.
- `/` stays static: rendering never calls GitHub (GHB-069); `node scripts/check-prod-routes.mjs` passes after `pnpm build` in Task 6.
- Cache: one new tag `cacheTags.github = "github"`; every write that changes `getGithubHome()` goes through `commitAndRevalidate([cacheTags.github, …], …)`.
- Folder conventions as Testimonials: `src/features/github/{index.ts,client.tsx,api/,server/,schemas/,lib/,components/{admin,public}/,__tests__/}`; features import each other only through `index.ts` / `client.tsx`; `site-settings` never imports `github` (the page passes the card through a new `github` slot). Server components by default; each `"use client"` file starts with `// client: <reason>`.
- Migrations additive; this slice owns `0018_github.sql`. DB tests on the slice's own Neon test branch (`pnpm db:migrate:test`), never the owner database.
- Sample data only in `src/server/db/seed-sample.ts` (GHB-090). No hardcoded user-visible content outside the drawn UI copy.
- Stage by explicit path; never stage wholesale.
- Before reporting a task done: `pnpm lint`, `pnpm typecheck`, `pnpm test`, the task's db tests and Playwright projects, `pnpm check:spec-coverage`; `pnpm verify`, `pnpm build` and `node scripts/check-prod-routes.mjs` at the end of Task 6.

## Test commands

- Unit: `pnpm vitest run src/features/github src/features/site-settings src/features/sections src/features/profile`.
- Time zones: `TZ=Asia/Dhaka pnpm vitest run src/features/github/__tests__/calendar.test.ts`, then `TZ=America/Los_Angeles` and `TZ=UTC` (GHB-014).
- DB: `pnpm db:migrate:test` then `pnpm vitest run src/features/github/__tests__/*.db.test.ts`.
- e2e: `pnpm e2e --project=desktop-1440 e2e/admin/github-settings.spec.ts`, `pnpm e2e --project=mobile-390 e2e/admin/github-settings.spec.ts`, `pnpm e2e --project=desktop-1920 --project=desktop-1440 --project=tablet-768 --project=mobile-390 --workers=1 e2e/github/`.
- Whole: `pnpm verify`; `pnpm build && node scripts/check-prod-routes.mjs`.

## Review focus

Reviewers check these first:
1. **The token never leaks:** not in any API response (GitHub routes, settings routes, `GET /api/admin/settings/secrets`), not in page HTML or RSC payloads, not in logs (`console.*` spies), not in thrown or returned errors, not in `github_snapshot.last_error_code`, not in the client bundle (`server-only` on every module that reads it; `client.tsx` exports only the card and the Retry island), not in client state after save, not in the URL or `localStorage`. The existing generic `PUT /api/admin/settings/secrets/github.token` stays (SET-007) but the card never uses it.
2. **GitHub failures are total and quiet:** 401 `bad_credentials`, `user_not_found` (GraphQL `NOT_FOUND` and `user: null`), `rate_limited` (primary `x-ratelimit-remaining: 0` with reset, secondary `retry-after`, GraphQL `RATE_LIMITED`), other 403, 5xx, timeout, invalid JSON, schema drift, oversize body: each maps to one code, keeps the last snapshot, and never throws past the service. Nothing automatic runs before `rate_limit_reset_at`.
3. **Private contributions:** the total is GitHub's `totalContributions` as returned; nothing adds `restrictedContributionsCount`; no private scope is requested; the admin helper explains the GitHub profile switch.
4. **Time zone and week start:** dates stay `YYYY-MM-DD` strings; no local `Date` parsing; Sunday-first columns; partial first and last weeks; the same output under three `TZ` values; month labels by "the week containing the 1st".
5. **Empty account:** all-zero calendar renders every cell L0 with "0 contributions in the last year" and hides the hero stat; "1 contribution" singular.
6. **Very large counts:** level 4 at 10+ including thousands per day; totals in the millions format and fit (the stat may wrap, never clip); unsafe, negative or fractional numbers are `bad_response`.
7. **Username injection:** validated by the one regex at the API and again in the client; only the `$login` variable carries it; the query is a constant; the "View on GitHub" href is built from the validated value; pasted URLs and `@` are reduced before validation.
8. **SSRF-free:** one constant URL, `redirect: "error"`, no URL parameters anywhere, the public routes take no input; a test asserts every fetch call's URL equals `GITHUB_GRAPHQL_URL`.
9. **Throttle and single flight:** the conditional `UPDATE … RETURNING` claim; the cron no-op under 20 h; Retry no-op under 10 min; concurrent calls make one request (db test with two parallel refreshes).
10. **Static `/` and freshness:** `/` prerendered; `getGithubHome` and the hero provider read only the database; every write that changes the public view revalidates `github`; a username change removes the old snapshot (another person's calendar is never shown under the new handle) and `getGithubHome` also ignores a snapshot whose username differs (safe even through the generic settings PATCH).
11. **Figma fidelity:** `34:232` / `65:3625` / `65:1729`, `56:374`, `56:752`, `123:7337` / `123:7351` / `123:7365` with both layers where drawn; the undrawn admin card strict only with OD-261 cited; fixtures equal the drawing (cell levels from the layer names, total 1045).

## Reused vs new

| Need | Reused (from) | New |
|---|---|---|
| Username storage and rule | `site_settings.github_username`, `githubUsername` schema, site-settings service with `version` | the GitHub route writes it through the site-settings barrel |
| Token storage | `saveSecret`, `readSecret`, `deleteSecret`, `secretStatusFor`, `ReenterRequiredError` | none |
| Admin card | Storage card parts (`settings-card-shell`, Field, connection row, badges), `useUnsavedChanges`, `adminFetch`, toasts | `GithubCard`, `github` slot in `SettingsFrame` |
| Public chrome | `SectionHeader` (`suffix`), page rows, hatch dividers, `SECTION_META.github` | `GithubSection`, `ContributionCard`, `HeatmapGrid`, `GithubLoading`, `GithubError`, `RetryButton` |
| Registries | `registerSectionPresence`, `registerSectionSummary`, `registerHeroProofStat` | none |
| Rate limits | `rateLimit` (Postgres), client HMAC key as the contact budget | budgets `githubTest`, `githubRetry` |
| Cache | `commitAndRevalidate`, `cacheTags` | `cacheTags.github` |

## Tasks

### Task 1: Data, schema and migration (GHB-001, GHB-008)

Files: `src/server/db/schema/github.ts` (+ export from `src/server/db/schema/index.ts`), `drizzle/0018_github.sql` and the journal/snapshot from `pnpm drizzle-kit generate` (rename the generated file to `0018_github.sql` and its journal tag accordingly), `src/server/cache/tags.ts` (`github: "github"`), tests `src/features/github/__tests__/github-schema.db.test.ts`, `src/server/cache/tags.test.ts` (extend if it exists, else add the case to the feature test).

Interfaces:
- `githubSnapshot` table per GHB-001: `id smallint pk default 1 check (id = 1)`, `username text not null`, `calendar jsonb`, `total integer`, `fetchedAt`, `lastAttemptAt`, `lastErrorCode text`, `lastErrorAt`, `rateLimitResetAt` (all `timestamptz` nullable), `updatedAt timestamptz not null default now()` with `$onUpdate`.
- `type GithubSnapshotRow = typeof githubSnapshot.$inferSelect`.

Steps:
1. Write `[GHB-001]` db test: the table exists, a second row with `id = 2` fails the check, there is no column whose name contains `token` or `secret`. Run: fails (no table).
2. Write the Drizzle schema, generate, rename to `0018_github.sql`, `pnpm db:migrate:test`. Run: passes. Run `pnpm drizzle-kit generate` again: "No schema changes".
3. Write `[GHB-008]` unit test (`cacheTags.github === "github"`), add the tag. Run: passes.
4. Spec: `**Delivered: GHB-001, GHB-008**` with the Task 1 note.

### Task 2: GitHub client, calendar model and refresh service (GHB-002..GHB-007, GHB-010..GHB-015, GHB-021, GHB-022 server part, GHB-023)

Files: `src/features/github/{schemas/github.ts,lib/calendar.ts,lib/format.ts,server/client.ts,server/errors.ts,server/snapshot.ts,server/refresh.ts,server/home.ts,index.ts}`, `src/server/rate-limit/budgets.ts` (`githubTest: { limit: 10, windowSeconds: 600 }`, `githubRetry: { limit: 5, windowSeconds: 600 }`), tests `src/features/github/__tests__/{calendar.test.ts,format.test.ts,client.test.ts,client-secrecy.test.ts,refresh.db.test.ts,home.db.test.ts}`, a fetch stub helper `src/features/github/__tests__/support/github-fetch.ts` (canned GraphQL responses built from the Figma fixture; asserts the URL on every call).

Interfaces:
- `GITHUB_GRAPHQL_URL`, `CONTRIBUTIONS_QUERY` (module constants, `server/client.ts`).
- `type GithubFailureCode = "not_configured" | "invalid_username" | "bad_credentials" | "user_not_found" | "rate_limited" | "forbidden" | "github_unavailable" | "network" | "bad_response" | "token_unreadable"`.
- `fetchContributionCalendar(input: { login: string; token: string }, deps?: { fetch?: typeof fetch; now?: () => Date }): Promise<{ ok: true; calendar: GithubCalendar; warnings: GithubWarning[] } | { ok: false; code: GithubFailureCode; status?: number; resetAt?: Date }>`.
- `type GithubCalendar = { username: string; total: number; weeks: { days: { date: string; count: number; level: 0 | 1 | 2 | 3 | 4 }[] }[] }`; `normaliseCalendar(json, login): GithubCalendar` (Zod; last 53 weeks), `levelFor(count)`, `monthLabels(weeks): { label: string; column: number }[]`, `weekdayOf(date)` (UTC arithmetic on the string).
- `formatTotal(n)` / `contributionsLine(n)` ("1045 contributions in the last year", singular at 1, OD-267), `formatStatValue(n)` ("1,045").
- `refreshGithubSnapshot(opts: { trigger: "owner" | "cron" | "retry" }, deps?: RefreshDeps): Promise<{ ok: true; total: number; fetchedAt: Date; warnings: GithubWarning[] } | { ok: false; code: GithubFailureCode; retryAfter?: number } | { ok: false; code: "throttled" }>` with the claim of GHB-005 (`cron`: 20 h on `fetched_at`; `retry`: 10 min on `last_attempt_at`; `owner`: only `rate_limit_reset_at`).
- `deleteGithubSnapshot(tx)`; `readGithubSnapshot()` (uncached, admin).
- `getGithubHome(): Promise<GithubHomeView>` (`"use cache"`, `cacheTag(cacheTags.github, cacheTags.siteSettings)`, `cacheLife("max")`), `type GithubHomeView = { state: "absent" } | { state: "pending" | "error"; username: string; profileUrl: string } | { state: "ready"; username: string; profileUrl: string; calendar: GithubCalendar; total: number; fetchedAt: string }`.

Steps (TDD, one id per test):
1. `calendar.test.ts`: `[GHB-002]` normalise the Figma fixture (371 days, total 1045, levels equal the layer names), 54 weeks trimmed to 53, each Zod rejection; `[GHB-014]` same output under three `TZ` values, Sunday-first, partial weeks; `[GHB-062]` month labels and columns for the fixture equal `34:239`..`34:250`; `[GHB-015]` 5,000 per day is level 4, unsafe/negative/fractional rejected. Implement `lib/calendar.ts`. Pass.
2. `format.test.ts`: `[GHB-061]` line text incl. singular and 0 (view-model part), `[GHB-080]` stat value grouping (format part). Implement `lib/format.ts`.
3. `client.test.ts`: `[GHB-010]` exact request (URL, method, headers, `redirect`, `cache`, timeout signal, body `{ query: CONTRIBUTIONS_QUERY, variables: { login } }`), 1 MB cap; `[GHB-011]` each injection input refused with zero fetch calls; `[GHB-012]` one test per mapping row; `[GHB-013]` `x-oauth-scopes: repo, delete_repo` gives `broad_scopes`, empty header none, non `github_pat_` gives `not_fine_grained`. Implement `server/client.ts` and `server/errors.ts`.
4. `client-secrecy.test.ts`: `[GHB-021]` sentinel token never appears in `console.*` output or in `JSON.stringify` / `String()` of any result or thrown value across every failure path; `[GHB-022]` (server part) every module importing `readSecret` or the client starts with `import "server-only"` (source scan of `src/features/github/server`).
5. `refresh.db.test.ts`: `[GHB-004]` success upsert and revalidation (memoised cache stand-in as SET-012), failure keeps the calendar and records the code, pending→error revalidates, `not_configured` makes no call; `[GHB-005]` cron no-op under 20 h, retry no-op under 10 min, nothing before `rate_limit_reset_at`, two parallel refreshes make one fetch; `[GHB-023]` an undecryptable secret gives `token_unreadable`.
6. `home.db.test.ts`: `[GHB-003]` each state, a mismatched-username snapshot ignored, missing table gives `absent`, no fetch performed (fetch stub that throws); `[GHB-068]` (db part) a failed refresh leaves `ready` unchanged.
7. GHB-006 and GHB-007 db tests live in Task 3 (they go through the route) but the service functions they call (`deleteGithubSnapshot`, the "changed" detection) are written here.
8. Export through `index.ts` (server-safe). Spec Delivered line and note.

### Task 3: Hono API, cron and registrations (GHB-006, GHB-007, GHB-020 db part, GHB-030..GHB-036, GHB-046 unit part, GHB-080, GHB-081)

Files: `src/features/github/api/github-routes.ts` (`adminGithubRoutes`, `publicGithubRoutes`, `cronGithubRoutes`, `type GithubDeps`), mount in `src/server/app.ts` (`/admin/github`, `/github`, `/cron/github-refresh`), `vercel.json` (new: `{ "crons": [{ "path": "/api/cron/github-refresh", "schedule": "0 5 * * *" }] }`), `src/features/github/server/{admin-view.ts,registrations.ts}`, `src/features/github/index.ts` (calls `registerGithubHooks()` at import, as Testimonials), the route table check, tests `src/features/github/__tests__/{github-routes.db.test.ts,github-routes.test.ts,registrations.test.ts,hero-stat.db.test.ts,vercel-cron.test.ts}`.

Interfaces:
- `GET /api/admin/github`, `PUT /api/admin/github` (`githubSaveSchema = z.strictObject({ username: githubUsername.nullable(), token: z.string().trim().min(20).max(255).regex(/^\S+$/).optional(), version: z.number().int().nonnegative() })`), `DELETE /api/admin/github/token`, `POST /api/admin/github/test`: `requireOwner(resolveAuth)` (second factor), origin check, `bodyLimit` 8 KB, `Cache-Control: no-store`.
- `GET /api/cron/github-refresh` → `{ refreshed: boolean }`; `POST /api/github/refresh` (same-origin, empty body, `githubRetry` budget) → `{ state }`.
- `GithubDeps = { db?, keySource?, fetch?, now?, revalidate? }` threaded to the service so route tests inject `fetch`.
- `registerGithubHooks(deps?)`: `registerSectionPresence("github", async () => (await readHome()).state !== "absent")`; `registerSectionSummary("github", …)` (GHB-046 texts); `registerHeroProofStat("github-contributions", GITHUB_STAT_ORDER /* 3 */, …)` returning `{ value: formatStatValue(total), label: "GitHub contributions this year" }` only for `ready`, total > 0 and the `github` section shown by the layout (OD-273; read through the sections barrel so the layout tag joins the profile cache entry). No admin nav count, no Overview source (OD-276), no sitemap, no SEO rule.

Steps:
1. `github-routes.db.test.ts`: `[GHB-030]` body shape and `no-store`; `[GHB-031]` field paths, stale `version` 409 writes neither username nor token, success saves both and returns `refresh`; `[GHB-006]` changed username/token awaits one refresh then revalidates `github` and `site-settings`, unchanged save makes zero fetches; `[GHB-007]` username change deletes the old snapshot in the settings transaction, removal makes `absent`, token removal keeps the snapshot; `[GHB-032]`; `[GHB-033]` result shapes and the 429 with `Retry-After` from the real budget; `[GHB-034]` and `[GHB-035]` throttle, no-input, minimal bodies; `[GHB-020]` (db part) a sentinel token saved through `PUT` is absent from every response of every GitHub and settings route. Implement routes and `admin-view.ts`.
2. `github-routes.test.ts`: `[GHB-036]` route table: admin owner-only, two public routes, none takes a URL.
3. `vercel-cron.test.ts`: `[GHB-034]` (unit part) `vercel.json` has exactly the one daily cron on the route.
4. `registrations.test.ts`: `[GHB-046]` the three summary texts and no line without a username; `[GHB-080]` stat for ready / zero / pending / hidden section; presence true for pending, error and ready.
5. `hero-stat.db.test.ts`: `[GHB-081]` `getHeroProofStats()` changes after a refresh (memoised cache stand-in), order 3 between Experience and Projects.
6. Docs touch: `docs/features/site-settings/spec.md` "Remaining" line points the GitHub username UI to this slice. Spec Delivered line and note.

### Task 4: Admin GitHub card (GHB-020 e2e part, GHB-022 client part, GHB-040..GHB-045, GHB-047, GHB-048)

Files: `src/features/site-settings/components/settings-frame.tsx` (a `github?: ReactNode` slot and the "GitHub" sub-nav item after Storage, as the `contact` slot), `src/app/(admin)/admin/(shell)/settings/page.tsx` (reads the admin view through the github barrel, passes `<GithubCard initial=… />` from `@/features/github/client`), `src/features/github/components/admin/{github-card.tsx,github-card.figma.ts,token-field.tsx,remove-token-dialog.tsx}`, `src/features/github/lib/admin.ts` (username paste reduction, failure and warning copy of GHB-045), `src/features/github/client.tsx`, tests `src/features/github/__tests__/{admin-lib.test.ts,client-barrel.test.ts}`, `e2e/admin/github-settings.spec.ts`, `e2e/support/github-fixture.ts` (writes username, snapshot rows and the sentinel secret on the test branch; never calls a route that refreshes).

Interfaces: `GithubCard({ initial: GithubAdminView })` (`// client: form state, dirty tracking and save`); `reduceUsernameInput(raw)`; `failureMessage(code, resetAt?)`, `warningMessage(code)`. Values in `github-card.figma.ts` come from the Storage card `2092:16773` (header, body padding, field, connection row `2092:16781`, badge, footer `2092:16789`, buttons `2092:16915` and `2092:16790`), each with a comment citing the node and OD-261.

Steps:
1. `admin-lib.test.ts`: `[GHB-042]` paste reduction (`https://github.com/x`, `@x`, trailing slash) then validation; `[GHB-045]` one message per code and warning.
2. `client-barrel.test.ts`: `[GHB-022]` (client part) `client.tsx` exports only `GithubCard` and `RetryButton`, and none of its import graph reaches `server/` (as the existing barrel tests).
3. `github-settings.spec.ts` (desktop-1440, mobile-390; production server, test branch, `e2eDbLock`, serial): `[GHB-040]` card, anchor and sub-nav order, strict values Light/Dark/one accent; `[GHB-041]` the three badges from fixture states; `[GHB-043]` mask, Replace, Remove with the dialog (Remove hits the real route: no refresh), unreadable state; `[GHB-044]` username-only save on the real route, token save and 409 through `page.route`; `[GHB-045]` each Test connection response through `page.route`, disabled while dirty; `[GHB-020]` sentinel absent from HTML and every response; `[GHB-047]` 390 layout and `#github` scroll; `[GHB-048]` axe Light and Dark.
4. Implement the slot, card, field and dialog. Spec Delivered line and note.

### Task 5: Public section and its states (GHB-060..GHB-069 except GHB-062 unit part)

Files: `src/features/github/components/public/{github-section.tsx,contribution-card.tsx,heatmap-grid.tsx,heatmap-legend.tsx,github-loading.tsx,github-error.tsx,retry-button.tsx,github-public.figma.ts}`, `src/features/github/index.ts` (exports `GithubSection`, `getGithubHome`), `src/app/(site)/page.tsx` (fetch `getGithubHome()` when `has("github")`, push `<GithubSection key="github" view={…} title={title} intro={intro} />` in layout order), `e2e/figma-baseline/{desktop-1920,desktop-1440,tablet-768,mobile-390}/github-*.png` (hosted MCP 1x exports of `34:232`, `65:3625`, `65:1729`, `56:374`, `56:752`; registered in `e2e/figma-baseline/manifest.json`), tests `src/features/github/__tests__/{github-section.test.tsx,no-network-render.test.tsx}`, `e2e/github/github-section.spec.ts`, `src/app/(site)/page.test.tsx` (the `github` branch).

Interfaces: `GithubSection({ view: Exclude<GithubHomeView, { state: "absent" }>, title, intro })` (server); `HeatmapGrid({ weeks })` (server; 53 columns, empty slots for partial weeks, `role="img"`, cells `aria-hidden` with `data-date` / `data-level`, fill `bg-chart-heat-<n>`, `radius-xs`); the small-width scroller is a client island only for the initial scroll to the end (`// client: scrolls the calendar to the latest weeks on mount`) with a CSS fallback (`direction`/`justify-end`) so it works without JS; `RetryButton({ })` (`// client: posts the retry and reloads`).

Steps:
1. `github-section.test.tsx`: `[GHB-061]` view model (53x7, levels, line), `[GHB-063]` roles and labels, `[GHB-065]` pending renders the skeleton without numbers, `[GHB-066]` error copy and the `https://github.com/<username>` href, `[GHB-067]` all-zero.
2. `no-network-render.test.tsx`: `[GHB-069]` rendering the section and the hero with a throwing `fetch` succeeds.
3. `github-section.spec.ts` (four projects, `--workers=1`): `[GHB-060]` header, suffix, anchor, navbar and footer items; `[GHB-061]` both Figma layers at four widths (strict also Dark and one accent); `[GHB-062]` month labels (figma part); `[GHB-064]` scroller start position, keyboard scroll, no page overflow at 768 and 390; `[GHB-065]` loading frame; `[GHB-066]` error frame and Retry (the public route is real: with no token it returns quickly with `{ state: "error" }`; assert the reload); `[GHB-067]` all-zero fixture; `[GHB-068]` a recorded failure with a stored calendar still shows the calendar; `[GHB-063]` axe.
4. Implement the components and the page branch. Spec Delivered line and note.

### Task 6: Hero stat composition, seed, e2e sweep and docs (GHB-070, GHB-082, GHB-090, GHB-069 prod-routes part, docs)

Files: `src/server/db/seed-sample.ts` (username `alexrivera`, layout title "GitHub Contributions" and intro, the Figma-fixture snapshot; idempotent; skipped with a warning when the table is missing), `src/server/db/seed.test.ts` (sample shape), `e2e/github/hero-stat.spec.ts`, `e2e/github/github-freshness.spec.ts`, `docs/architecture.md`, `docs/deployment.md`, `docs/testing.md`, `docs/features/github/spec.md` (Status, Delivered), `docs/figma-issues.md` (implementation notes if any default changed while building).

Steps:
1. `[GHB-090]` seed shape test; implement the sample.
2. `hero-stat.spec.ts`: `[GHB-082]` four stats in order with both Figma layers on `123:7330` (1920), `123:7344` (768), `123:7358` (390).
3. `github-freshness.spec.ts`: `[GHB-070]` load `/` first, save a new username (no token stored), reload until the new handle and the pending frame show.
4. Docs: architecture (snapshot model, render never fetches, cron and throttles, single flight), deployment (fine-grained read-only token steps; never the `gh` CLI token; the Vercel cron in `vercel.json`; Hobby allows one daily cron; rotating `BETTER_AUTH_SECRET` means re-entering the token), testing (no network, snapshot fixtures, `page.route` for refreshing admin calls).
5. `pnpm verify`, `pnpm build`, `node scripts/check-prod-routes.mjs` (`/` still in the static shell list: GHB-069), `node scripts/check-spec-coverage.mjs --include-in-progress`. Spec status `done` when every id is delivered.
