# Platform core: spec

Feature code `PLT`. Source: design spec sections 7, 8, 8b, 13. No Figma nodes (no UI in this feature).

**Status: done** (Phase 2)

The shared server plumbing every feature builds on: the Hono app contract, middleware, database base, secret encryption, rate limiting and cache helpers.

## API contract and middleware

- **PLT-001** Every response carries an `x-request-id` header. An incoming valid `x-request-id` (8 to 64 chars of `[A-Za-z0-9_-]`) is reused; otherwise a new id is generated.
- **PLT-002** Every API error uses one JSON shape `{ "error": { "code", "message", "requestId" } }`. Unknown route gives 404 `not_found`; thrown errors give 500 `internal` with no stack or internal message; the cause is logged with the request id. Exception: `/api/auth/*` keeps Better Auth's own error body `{ code, message }` (its client parses that shape), except a 429, which is re-shaped into `rate_limited`; auth responses still carry `x-request-id` (PLT-001).
- **PLT-003** A Zod validation failure gives 400 `validation_failed` with `issues: [{ path, message }]` and never echoes secret fields.
- **PLT-004** A coarse in-memory rate limit applies to all `/api/*` routes (default 120 requests per minute per client key); the 121st request gets 429 `rate_limited` with `retry-after`. `/api/health` is exempt.
- **PLT-005** The client key is the first address of `x-forwarded-for` (Vercel), then `x-real-ip`, then `"unknown"`; a spoofed header cannot reset a window created by the platform-set value (documented in code; tests cover precedence).

## Postgres rate limiting

- **PLT-006** `rateLimit(name, key, { limit, windowSeconds })` counts in Postgres with one atomic upsert; the first `limit` calls in a window pass, the next fails with the remaining seconds.
- **PLT-007** Two concurrent calls never both take the last slot (test with parallel calls against the test database).
- **PLT-008** A new window starts after `windowSeconds`; expired rows are removed by a bounded cleanup that runs at most once per minute per process.
- **PLT-009** Budgets are named in one file: `auth` (5 per 15 min per client), `totp` (5 per 5 min), `contact` (5 per hour), `contactGlobal` (50 per hour site-wide, MSG-022), `contactNonce` (1 per 2 hours per contact form token, MSG-024), `upload` (30 presigns per hour per owner), `mediaProcess` (30 media processing calls per hour per owner, EXP-090), `seoCheck` (20 per minute per owner, SEO-024), `security` (10 per 15 min per owner, AUTH-050), each overridable only in code.

## Database base and seed

- **PLT-010** Drizzle migrations create `site_settings`, `secret`, `rate_limit` and the Better Auth tables; `pnpm db:migrate` is idempotent and `pnpm db:seed` is idempotent (running twice changes nothing).
- **PLT-011** `getDb()` returns one pooled client per process; the test database is reset between test files by a helper, never touching the production branch.

## Secrets at rest

- **PLT-012** `encryptSecret`/`decryptSecret` use AES-256-GCM with a key derived (HKDF) from `BETTER_AUTH_SECRET` and a per-record random salt and IV; round trip equals the input; ciphertext differs per call.
- **PLT-013** A tampered ciphertext, a ciphertext moved to another secret key, or a wrong `BETTER_AUTH_SECRET` never returns garbage: decrypt reports `reenter_required`. A missing record reads as `null` (not configured), which is different from an undecryptable one.
- **PLT-014** Secrets are write-only through the API: no response ever contains a stored secret or its ciphertext; reads return only `{ configured: boolean, updatedAt }`.

## Cache and revalidation

- **PLT-015** All cache tags come from one registry (`cacheTags`); a mutation helper `commitAndRevalidate(tags, work)` runs the DB work and returns success only after every tag was revalidated.
- **PLT-016** If revalidation throws, the API answers 500 `revalidate_failed` (the write stands, the client is told to retry); success is never reported with a stale cache.

## Scripts

- **PLT-017** `pnpm owner:create` and `pnpm owner:reset` are documented in `docs/deployment.md` and in `docs/features/auth/spec.md` (AUTH-010..012).
