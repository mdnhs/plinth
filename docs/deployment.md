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
There is exactly one owner and no public sign-up. The owner is created, and recovered, only from a terminal. Both scripts need just `DATABASE_URL` and `BETTER_AUTH_SECRET` (plus `BETTER_AUTH_URL` and `NEXT_PUBLIC_SITE_URL`, which the shared env check requires), read from `.env.local` through `--env-file`. They refuse to run without that explicit target (or `OWNER_TARGET=confirm`), and print only the database host, never a connection string. Check the host line before answering the prompts: it must be the database you mean.

**First owner.** Put the production values in `.env.local` (the `DATABASE_URL` of the Neon `production` branch and the same `BETTER_AUTH_SECRET` the deployment uses; otherwise sign-in fails after deploy) and run:

```
pnpm owner:create
```

It asks for the email, then the password twice (hidden, at least 12 characters). For automation the flags `--email` and `--password` skip the prompts, but a password in a flag lands in shell history; prefer the prompt. The script refuses when any user already exists.

**TOTP enrolment.** TOTP is mandatory: after `owner:create` the account cannot sign in without a code. The script prints an `otpauth://` URI (add it to an authenticator app: paste it into a QR generator you trust offline, or enter its `secret` value by hand) and **10 backup codes**. They are shown once and cannot be shown again. Store the backup codes in a password manager. The first successful sign-in with a code from the app confirms the enrolment. The app name in the authenticator is the site title from the settings (default `Plinth`).

**Backup codes.** Each code signs in once in place of an authenticator code. If they run low, run `pnpm owner:reset`, which issues ten new ones.

**Recovery and reset.** Lost password, lost authenticator, lost backup codes, or locked out by rate limits: run

```
pnpm owner:reset
```

It asks for a new password (hidden, twice), replaces the password and the TOTP secret (new URI and new backup codes, printed once), and deletes every session, so all signed-in browsers are signed out. It refuses when no owner exists (run `owner:create` then). Anyone with the database URL and the secret can run it, so protect `.env.local`.

**Test branch.** `pnpm owner:create:test` and `pnpm owner:reset:test` run the same scripts against the Neon `test` branch (`TEST_DATABASE_URL`), with the production-URL and test-marker guards of `pnpm db:migrate:test`; extra flags are passed through.

## Rotating `BETTER_AUTH_SECRET`
Generate a new value, `vercel env add` it for both environments with `--force` (or remove and add), redeploy. Sessions are signed with it, so all sessions end; secrets stored encrypted in the database (such as the GitHub token and R2 keys) must be re-entered in the admin.

## Deploying
- Preview: `pnpm dlx vercel@latest deploy --yes --scope sleep-sheet`.
- Check a preview that sits behind Vercel Authentication: `pnpm dlx vercel@latest curl /api/health --deployment <url> --scope sleep-sheet -- -s -i`.
- Production: `vercel deploy --prod` (not run yet; the `plinth.vercel.app` alias only works after the first production deployment).

## Verified (2026-11-24)
After the review fix, preview `https://plinth-38q5yzq3q-sleep-sheet.vercel.app` (own Neon `preview` branch and own secret): `GET /api/health` returned 200 `{"status":"ok","db":"up"}`.

Earlier check:
Preview `https://plinth-aklhx2bty-sleep-sheet.vercel.app`: `GET /api/health` returned 200 `{"status":"ok","db":"up"}`, `GET /api/nope` returned 404 `{"error":"not_found"}`, `/` returned 200 with an empty `<main>`. A first deploy failed because `.vercelignore` excluded `e2e`; fixed.

## Custom domain
Add in the Vercel dashboard (Domains), then update `BETTER_AUTH_URL` and `NEXT_PUBLIC_SITE_URL` and redeploy.

## Database migrations
1. Change the schema in `src/server/db/schema/`, then `pnpm db:generate` (writes SQL to `drizzle/`).
2. Review the generated SQL by hand (constraints, defaults, anything destructive) and commit it with the schema change.
3. Apply it to the Neon `test` branch only: `pnpm db:migrate:test` (reads `.env.test`, uses `TEST_DATABASE_URL`). `pnpm db:reset:test` empties the test tables; `pnpm db:seed:test` seeds the test branch. `pnpm db:seed` refuses to run unless `SEED_TARGET=confirm` is set or an env file is loaded with `--env-file`, and prints the host it writes to. Seeding is idempotent. The test branch carries a marker row in `_plinth_env`, written only by `pnpm db:migrate:test`.
4. Production is never migrated automatically: no build or deploy step runs migrations. When a phase is finished and the owner asks for a deploy, apply the committed SQL once to the `production` branch (and `preview`) with `pnpm db:migrate` and that branch's direct URL in `DATABASE_URL_UNPOOLED`, before deploying the code that needs it.
