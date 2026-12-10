# Deployment (Vercel)

## Project
- Vercel project: `plinth` in the `sleep-sheet` scope (Hobby), linked from this folder (`.vercel/`, git-ignored). The project is connected to the GitHub repository `mdnhs/plinth` (the local `origin`), so pushes to it deploy automatically.
- Framework: Next.js (detected), package manager pnpm (from `pnpm-lock.yaml`), build `pnpm run build`.
- `.vercelignore` keeps `.claude`, `docs`, `.github` and `skills-lock.json` out of CLI uploads. Do not ignore `e2e` or `tests`: `next build` type-checks them (`playwright.config.ts` imports `e2e/support/viewports`).

## Environment variables (Production and Preview)
Only these four exist; everything else is managed in the admin.

| Variable | Notes |
|---|---|
| `BETTER_AUTH_SECRET` | Generated for Vercel with `openssl rand -base64 48`; Production and Preview each have their own, both different from the local one. Stored as sensitive. |
| `BETTER_AUTH_URL` | `https://plinth.vercel.app` for now; change when a custom domain is added. Sensitive. |
| `NEXT_PUBLIC_SITE_URL` | Same value. Plain variable (public variables cannot be sensitive). |
| `DATABASE_URL` | Pooled Neon connection string of the `production` branch. Sensitive. Production uses the `production` branch; Preview uses a separate Neon branch named `preview` (its own pooled URL). |

Set with `printf '%s' "$VALUE" | pnpm dlx vercel@latest env add NAME production --sensitive --yes --scope sleep-sheet` (repeat for `preview`). Never print values.

**Do not set `BETTER_AUTH_TRUSTED_ORIGINS`** (or any other `BETTER_AUTH_*` variable besides the two above). Better Auth reads it from the environment and would trust those origins for its CSRF check. The app trusts exactly the origins of `BETTER_AUTH_URL` and `NEXT_PUBLIC_SITE_URL`; if Better Auth reports any other trusted origin, every `/api/auth/*` and `/api/admin/*` request fails with 500 until the variable is removed (fail closed, `assertTrustedOrigins` in `src/features/auth/server/auth.ts`).

## Client address and sign-in rate limits
Sign-in (5 per 15 min) and TOTP / backup-code verification (5 per 5 min each) are counted per client address, and every request on those paths counts, not only failures. The client address is read from `x-forwarded-for`, which is safe only because Vercel overwrites that header with the real client address. This is a hard assumption: behind a proxy that appends to the header instead, or on a host that passes a client-supplied value through, clients could choose their own key. When a request carries no single valid address, Better Auth puts all such clients in one shared bucket per path; an attacker could then use up the sign-in budget for everyone, and the owner is locked out until the window ends. Recovery: wait for the window (at most 15 minutes), or run `pnpm owner:reset`. Better Auth's account lockout (10 failed second factors, 15 minutes) applies across addresses.

## Owner setup, TOTP and recovery
There is exactly one owner and no public sign-up. The owner is created, and recovered, only from a terminal. Both scripts validate all four deployment variables with the same check as the app (`BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `NEXT_PUBLIC_SITE_URL`, `DATABASE_URL`) and read them from the file named by `--env-file` (`pnpm owner:*` pass `--env-file .env.local`). A `DATABASE_URL` exported in your shell is ignored, and without `--env-file` the script refuses. The script prints only the database host (never a connection string) and then requires you to confirm that host: type it when asked on a terminal, or pass `--confirm-host <host>` (the only way when there is no terminal). A wrong or missing confirmation stops before any connection is made. Unexpected errors print only the error class and code, never the message (database errors can carry parameters such as hashes).

**First owner.** Put the production values in `.env.local` (the `DATABASE_URL` of the Neon `production` branch and the same `BETTER_AUTH_SECRET` the deployment uses; otherwise sign-in fails after deploy) and run:

```
pnpm owner:create
```

It prints the host, asks you to type it, then asks for the email and the password twice (hidden, at least 12 characters). The flags `--email` and `--password` skip the prompts, but a password in a flag lands in shell history and is visible in `ps` to other users of the machine; prefer the prompt. The script refuses when any user already exists. If enrolment fails part-way, the half-created owner is removed and you can run it again.

**TOTP enrolment.** `owner:create` turns TOTP on: after it the account cannot sign in without a second factor. The script prints an `otpauth://` URI (add it to an authenticator app: paste it into a QR generator you trust offline, or enter its `secret` value by hand) and **10 backup codes**. They are shown once and cannot be shown again. Store the backup codes in a password manager. The secret is marked as enrolled when it is created (the plugin's own confirmation needs a code from your app), so a badly saved secret only shows when the first sign-in fails; the remedy is `pnpm owner:reset`. The app name in the authenticator is the site title from the settings (default `Plinth`).

**Second factors in the admin (owner decisions OD-126, OD-127).** Settings > Account & security manages the authenticator app, passkeys and backup codes; every change needs the current password, signs out every other device and is rate limited (10 per 15 minutes per owner). **The rule:** while the account has any second factor (an authenticator app or a passkey), a session counts only if it passed one; when it has none, **email and password alone open the admin**. The owner chose to allow removing the authenticator app at any time, even when that leaves password-only sign-in; the app warns before it happens. A passkey is only ever a second step after the password (there is no password-less passkey sign-in). Passkeys are bound to the host of `BETTER_AUTH_URL` (WebAuthn rpID and origin): changing that host (for example adding a custom domain) makes existing passkeys unusable, so keep a backup code or the authenticator app before you change it, then add the passkeys again.

**Backup codes.** Each code signs in once in place of a second factor; they exist only while a factor exists. Regenerate them in Settings (old ones stop working), or run `pnpm owner:reset`, which issues ten new ones.

**Recovery and reset.** Lost password, lost authenticator, lost backup codes, or locked out by rate limits: run

```
pnpm owner:reset
```

It asks for a new password (hidden, twice), replaces the password and the TOTP secret (new URI and new backup codes, printed once), deletes every passkey and every session (all signed-in browsers are signed out) and purges pending verification rows. It refuses when no owner exists (run `owner:create` then). If a reset fails part-way, sign-in stays blocked until a later reset succeeds. Anyone with the database URL and the secret can run it, so protect `.env.local`.

**Test branch.** `pnpm owner:create:test` and `pnpm owner:reset:test` run the same scripts against the Neon `test` branch (`TEST_DATABASE_URL`), after the production-URL and test-marker guards of `pnpm db:migrate:test`; they confirm the test branch's host themselves. Extra flags are passed through.

## Rotating `BETTER_AUTH_SECRET`
Generate a new value, `vercel env add` it for both environments with `--force` (or remove and add), redeploy. Sessions are signed with it, so all sessions end. The owner's TOTP secret and backup codes are also encrypted with it, so after a rotation the owner can no longer pass the second factor: run `pnpm owner:reset` right after rotating (with the new secret in `.env.local`), otherwise nobody can reach the admin. Other secrets stored encrypted in the database (such as the GitHub token and R2 keys) must be re-entered in the admin. The GitHub token then reads as unreadable: the GitHub card on `/admin/settings` shows "Re-enter the token.", refreshes answer `token_unreadable` and write nothing, and the home keeps showing the last stored calendar until the token is entered again (GHB-023). The contact form's keys are derived from it too (MSG-012, MSG-024): contact form tokens issued before the rotation stop verifying, so a visitor with the form open gets one silent retry with a fresh token; the contact rate-limit buckets restart under new client keys (old rows expire within the hour). No stored message is affected.

## Deploying

**Hard requirement: apply migrations to the target database before any build on it.** `next build` prerenders `/`
with the owner's saved theme, read from `site_settings` (docs/architecture.md, "Theme on the server"). That holds
for every database a build uses: the Neon `production` branch (production deploys), the `preview` branch (each
preview deploy) and the local `.env.local` database (`pnpm build`, `pnpm verify`, `pnpm dev`'s `/`). Run
`pnpm db:migrate` against it first (see "Database migrations" below).

- What fails otherwise: the build fails fast, by design, with `relation "site_settings" does not exist` while
  prerendering `/`. On Vercel the failed deployment is not promoted, so the previous deployment stays live.
- Why there is no default-theme fallback: a fallback would bake the default theme into a static shell that is
  cached until the next settings save (`cacheLife("max")`), so the live site would silently show the wrong theme.
  A failed build is visible and safe; a wrong cached theme is neither.
- Running migrations inside the Vercel build command (for example `pnpm db:migrate && next build`) is an owner
  decision and is not done: migrations stay a manual, reviewed step.

**Deploy checklist**

1. `pnpm db:migrate` on the target branch (production, or preview for a preview deploy).
2. Deploy (commands below).
3. After the first deploy with the database theme (and after any change to caching): sign in to the admin, save a
   theme once, and confirm that `/` on the Vercel URL shows the new theme on the next request (raw HTML:
   `class="… dark"` / `data-accent`). This checks tag revalidation across Vercel's instances and cache, which local
   `next start` cannot prove.

- Preview: `pnpm dlx vercel@latest deploy --yes --scope sleep-sheet`.
- Check a preview that sits behind Vercel Authentication: `pnpm dlx vercel@latest curl /api/health --deployment <url> --scope sleep-sheet -- -s -i`.
- Production: `vercel deploy --prod` (not run yet; the `plinth.vercel.app` alias only works after the first production deployment).

## Verified (2026-11-24)
After the review fix, preview `https://plinth-38q5yzq3q-sleep-sheet.vercel.app` (own Neon `preview` branch and own secret): `GET /api/health` returned 200 `{"status":"ok","db":"up"}`.

Earlier check:
Preview `https://plinth-aklhx2bty-sleep-sheet.vercel.app`: `GET /api/health` returned 200 `{"status":"ok","db":"up"}`, `GET /api/nope` returned 404 `{"error":"not_found"}`, `/` returned 200 with an empty `<main>`. A first deploy failed because `.vercelignore` excluded `e2e`; fixed.

## GitHub heatmap (deploy facts)
The GitHub section and the hero's third stat need no environment variable: the username and the token are entered by the owner in the admin, and the token is stored encrypted in the `secret` table (key `github.token`).

1. **Migration.** Apply `0018_github.sql` (creates the single-row `github_snapshot`; additive) with `pnpm db:migrate` on `production` and `preview` before deploying the code that reads it. The default seed sets no username, so a fresh install shows no GitHub section.
2. **Cron.** `vercel.json` declares one daily cron, `GET /api/cron/github-refresh` at `0 5 * * *` (UTC). Vercel Hobby allows one daily cron per project, so do not add another without moving to a paid plan. The route is public and takes no input; it refreshes at most once per 20 h and answers only `{ refreshed }`, so a stranger calling it cannot make more GitHub requests than the cron does. No `CRON_SECRET` is used (OD-264).
3. **Token (the owner creates it).** Never use or copy the `gh` CLI token (it has admin and delete scopes). Create a separate fine-grained personal access token at `https://github.com/settings/personal-access-tokens/new`: Resource owner = your account; Repository access = "Public repositories (read-only)"; no repository or account permissions (the public contribution calendar needs none); an expiry date you are willing to renew (when it expires the admin card shows the failure and the home keeps the last calendar). Private contributions show only if "Include private contributions on my profile" is on in your GitHub profile settings; the token needs no private scope.
4. **Admin.** Sign in, open `/admin/settings#github`, enter the GitHub username and the token, and Save GitHub: the save refreshes once and revalidates `/`. Test connection checks the stored token at any time. The token is write-only: the card shows only that it is saved, with Replace and Remove.
5. **After a `BETTER_AUTH_SECRET` rotation** the token must be entered again (see "Rotating `BETTER_AUTH_SECRET`").

## Custom domain
Add in the Vercel dashboard (Domains), then update `BETTER_AUTH_URL` and `NEXT_PUBLIC_SITE_URL` and redeploy.

## Database migrations
1. Change the schema in `src/server/db/schema/`, then `pnpm db:generate` (writes SQL to `drizzle/`).
2. Review the generated SQL by hand (constraints, defaults, anything destructive) and commit it with the schema change.
3. Apply it to the Neon `test` branch only: `pnpm db:migrate:test` (reads `.env.test`, uses `TEST_DATABASE_URL`). `pnpm db:reset:test` empties the test tables; `pnpm db:seed:test` seeds the test branch, including the fictional **sample** profile used by tests. `pnpm db:seed` refuses to run unless `SEED_TARGET=confirm` is set or an env file is loaded with `--env-file`, and prints the host it writes to. Seeding is idempotent.

   **Seeding production.** The default `pnpm db:seed` is the only seed for `production` / `preview`: it writes the neutral `site_settings` and `homepage_layout` rows and nothing else. It creates no `profile` row, so no identity is published until the owner fills in and publishes Profile & hero in the admin (until then `/` shows the site title only, and `GET /api/profile/public` is 404). The sample identity (`src/server/db/seed-sample.ts`) is seeded only with the explicit flag `--sample` (`pnpm db:seed:test` passes it), and `scripts/db-seed.mts` refuses `--sample` on any database without the test marker, so it can never reach production. Never pass `--sample` by hand. The test branch carries a marker row in `_plinth_env`, written only by `pnpm db:migrate:test`.
4. Production is never migrated automatically: no build or deploy step runs migrations. When a phase is finished and the owner asks for a deploy, apply the committed SQL once to the `production` branch (and `preview`) with `pnpm db:migrate` and that branch's direct URL in `DATABASE_URL_UNPOOLED`, before deploying the code that needs it.

**Migrations at the end of Phase 2**, applied in this order by `pnpm db:migrate` (journal `drizzle/meta/_journal.json`):

| File | What it does |
|---|---|
| `0000_empty_wonder_man.sql` | Creates `site_settings` (single row: check constraint on `id`, `version`, theme, title, description, storage fields), `secret` (encrypted values by key) and `rate_limit` (Postgres limiter windows). |
| `0001_past_shaman.sql` | Adds `rate_limit.expires_at` (bounded cleanup of expired windows, PLT-008). |
| `0002_curved_spirit.sql` | Creates the Better Auth tables `user`, `session`, `account`, `verification`, `two_factor` with their foreign keys and indexes. |
| `0003_nifty_boomerang.sql` | Adds the index `rate_limit_expires_at_idx` on `rate_limit(expires_at)` for the bounded cleanup (PLT-008). |
| `0004_mute_william_stryker.sql` | Creates `homepage_layout` (single row: ordered section visibility array, optimistic `version`, `updated_at`) for Phase 3 (`SEC-001`). |
| `0005_ambitious_odin.sql` | Adds Phase 3 `site_settings` columns (`contact_email`, `storage_check_ok`, `storage_check_reason`, `meta_title`, `og_image_key`, `title_template`, `seo_indexing_enabled`, `seo_sitemap_enabled`, `seo_structured_data_enabled`, `seo_canonical_enabled`, `seo_check_at`, `seo_check_result`). |
| `0006_clumsy_jack_murdock.sql` | Creates single-row `profile` table (published columns, nullable `draft` JSONB, `version`, `draft_updated_at`, `published_at`, `updated_at`) for Phase 4 (`PRO-001`). |
| `0008_thankful_lucky_pierre.sql` | Additive: creates `passkey` (WebAuthn credentials used only as a second step, OD-126) and adds the nullable `session.second_factor` (how a session passed the second factor, AUTH-044). |

Migrations `0000`..`0005` are on `test` and `.env.local`; `0006_clumsy_jack_murdock.sql` has been applied and seeded on the `test` Neon branch. When ready to deploy Phase 4, run `pnpm db:migrate` and then the default `pnpm db:seed` (never `--sample`) against `production` / `preview`; the owner then publishes the real profile from `/admin/profile`.

## Security headers on Vercel
`next.config.ts` sends the CSP and security headers (`src/server/security-headers.ts`, SEO-007). On preview deployments the Vercel toolbar and its feedback/comments widget load scripts, frames and connections from Vercel origins that the CSP does not allow, so the browser console shows CSP violations from the toolbar there. That is expected noise from the preview tooling, not a site problem; production has no toolbar. Do not widen the CSP for it.

## Secrets stored in the database
Only the four variables above live in the environment. Every other credential (Phase 2: `github.token`, `storage.r2.secretAccessKey`) is saved through `PUT /api/admin/settings/secrets/:key` (allow list; unknown keys are 400), encrypted with AES-256-GCM under a key derived (HKDF) from `BETTER_AUTH_SECRET`, with a random salt and IV per record and the secret key name bound as additional data. The API never returns a value or ciphertext, only `{ key, configured, updatedAt }`. A record that cannot be decrypted (secret rotated, row tampered or moved) reads as `reenter_required` and must be entered again in the admin; storage then answers 409 `storage_not_configured`.

## Rate limits
| Limit | Where | Budget |
|---|---|---|
| Coarse flood limit | in memory, per server instance, every `/api/*` except `/api/health` | 120 per 60 s per client key |
| `auth` | Postgres (`rate_limit`, name `better-auth`), Better Auth `/sign-in/email` | 5 per 15 min per client address |
| `totp` | Postgres, `/two-factor/verify-totp`, `/two-factor/verify-backup-code`, `/two-factor/passkey/options` and `/two-factor/verify-passkey` (each path its own window) | 5 per 5 min per client address |
| `security` | Postgres, every password re-entry under `/api/admin/security/*` | 10 per 15 min per owner |
| Better Auth default | Postgres, `sign-out` and `get-session` (one bucket per client); every other `/api/auth/*` path is 404 (AUTH-049) | 100 per 60 s |
| `upload` | Postgres, `POST /api/admin/storage/presign` (after the driver check, so a 409 costs nothing) | 30 per hour per owner |
| `contact` | Postgres, `POST /api/contact` (every attempt, before parsing; keyed by an HMAC of the client address, an IPv6 address by its /64) | 5 per hour per client |
| `contactGlobal` | Postgres, `POST /api/contact`, spent only after the honeypot and the token pass (refused as 429 `site_busy`) | 50 per hour site-wide |
| `contactNonce` | Postgres, each timing token's nonce (single use) | 1 per 2 hours per token |
| `githubTest` | Postgres, `POST /api/admin/github/test` | 10 per 10 min per owner |
| `githubRetry` | Postgres, the public Retry `POST /api/github/refresh` (keyed by the contact client HMAC); the refresh itself is throttled to one GitHub request per 10 min | 5 per 10 min per client |

Budgets are code constants in `src/server/rate-limit/budgets.ts`; they are not settings. The client key rule and its Vercel assumption are in "Client address and sign-in rate limits" above.

## Contact form behind other hosts and domains
- **Origin check.** `POST /api/contact` accepts only requests whose `Origin` equals the origin of `NEXT_PUBLIC_SITE_URL` (MSG-021); anything else is 403. So a Vercel preview URL, or a `www` / apex host that is served without redirecting to the canonical one, cannot submit the form. Redirect every alternate host to the canonical domain (Vercel Domains: "Redirect to"), and test the form on the production domain, not on a preview.
- **Client key.** The per-client budget reads the first `x-forwarded-for` address, then `x-real-ip`; with neither header the key is `"unknown"`. On Vercel the header is always set. On a host that sets neither, every visitor shares one key, so all of them share one 5-per-hour `contact` budget (and the 120-per-minute flood limit); set one of the headers at the proxy before going live there.

## Environment check and the build-time database probe
The app validates the four variables on first use (`src/server/env.ts`); the owner scripts use the same check. `pnpm e2e` first probes its database (`assertE2eDatabaseReady`, `scripts/lib/probe-settings-table.mjs`) and fails with the fix to run when `site_settings` is missing, because the production build prerenders `/` from it. No other variable (`E2E_PORT`, `E2E_DEV_PORT`, `TEST_DATABASE_URL`, `R2_LIVE_TEST`) is app configuration; they are test-runner settings.

## First deploy traps
- **The production owner needs production's `BETTER_AUTH_SECRET`.** `owner:create` encrypts the TOTP secret and backup codes with the `BETTER_AUTH_SECRET` of the env file it reads. Run with the local secret (different from Vercel's), the owner exists but the deployed app cannot decrypt the TOTP secret, so the second factor always fails. Recommended: keep the production values in a separate git-ignored file (for example `.env.production.local` holding the four variables with production's `DATABASE_URL` and `BETTER_AUTH_SECRET`) and run `pnpm exec tsx scripts/owner-create.ts --env-file .env.production.local` (the same for `scripts/owner-reset.ts`). `pnpm owner:create` itself always reads `.env.local`.
- **Sign-in on preview deployments.** Each preview deploy has its own URL, but `BETTER_AUTH_URL` / `NEXT_PUBLIC_SITE_URL` name one origin, and the origin checks (Better Auth on `/api/auth/*`, `requireOwner` on admin mutations) trust only those. Sign-in and admin writes on a per-deploy preview URL therefore fail (403 or Better Auth's invalid-origin error); test the admin on the origin the variables name.
- **`revalidate_failed` means the save happened.** A 500 `revalidate_failed` from a settings write means the row was written and its `version` was bumped; only the cache refresh failed. The admin UI must reload the settings (new `version`) before retrying, otherwise the retry gets 409 `version_conflict`.

## Owner decisions pending
- **HSTS `includeSubDomains` and `preload`.** The header is `Strict-Transport-Security: max-age=63072000` (two years) only. `includeSubDomains` would force HTTPS on every subdomain of the custom domain (including ones not served by this app), and `preload` is a near-permanent commitment submitted to browser lists. Decide once the custom domain is chosen; until then neither is sent.
- **Migrations in the build command.** Migrations are a manual, reviewed step that must run before every build on a database (see "Deploying"). Running `pnpm db:migrate` inside the Vercel build command would remove the manual step but apply unreviewed SQL on each deploy; not done unless the owner decides otherwise.
- **Phase-end deploy.** Apply migrations `0000`..`0003` to the `production` and `preview` branches, deploy once, create the owner with `pnpm owner:create` against production, and run the deploy checklist's theme check. Only when the owner asks.
- **Client address behind another host.** The sign-in limits trust `x-forwarded-for` as set by Vercel. Moving to another host or adding a proxy needs a decision on the client key first.
- **Default Open Graph image.** It is a placeholder until the per-page OG slice (OD-48 in `docs/figma-issues.md`).
