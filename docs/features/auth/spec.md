# Authentication: spec

Feature code `AUTH`. Source: design spec sections 8, 8b, 18. UI (sign-in and TOTP screens) is built in Phase 3 from the Figma admin nodes; Phase 2 delivers the server side, scripts and tests.

**Status: in progress**

**Delivered: AUTH-001..AUTH-013**

- Phase 2 scope delivered: Better Auth server (email, password, TOTP, backup codes), sign-up off, rate limits, `requireOwner`, sessions, origin check, owner scripts, the HTTP sign-in proof (AUTH-001..013, all enforced by `pnpm check:spec-coverage` through the Delivered line).
- Remaining for Phase 3: the sign-in and TOTP screens from the Figma admin nodes (sign-out button, error and rate-limit states in the UI). Their cases are added here when that slice is specified and go into the Delivered line when built.

Single owner. Email and password plus TOTP only. No email service, public sign-up disabled.

## Server

- **AUTH-001** Better Auth is mounted under `/api/auth/*` inside the Hono app, with the Drizzle adapter and the project database; session cookie is `httpOnly`, `secure` in production, `sameSite=lax`. Its responses keep Better Auth's own error body `{ code, message }` (the PLT-002 exception: its client parses it); only a 429 is re-shaped into the API's `rate_limited` error, and every auth response carries `x-request-id`.
- **AUTH-002** Public sign-up is disabled: `POST /api/auth/sign-up/email` returns an error and creates no user.
- **AUTH-003** Sign-in with a correct password for an owner who has TOTP enabled does not create a session; it returns a two-factor challenge. A correct TOTP code then creates the session; a wrong code does not.
- **AUTH-004** Backup codes: enabling TOTP returns 10 single-use backup codes once; each code works once and then fails.
- **AUTH-005** Sign-in is rate limited (`auth` budget) and TOTP verification (`totp` budget); the 6th failure in the window gets 429 `rate_limited`, also for a correct code.
- **AUTH-006** Wrong email and wrong password give the same response and timing class (no account enumeration).
- **AUTH-007** `requireOwner` Hono middleware: no session gives 401 `unauthorized`; a valid session passes and exposes `c.get("owner")`. Every `/api/admin/*` route uses it (a route-table test fails if an admin route lacks it).
- **AUTH-008** Sessions expire after 30 days idle-extended every 24 hours; signing out invalidates the session server side.
- **AUTH-009** Mutating admin requests from another origin are rejected (Better Auth origin check plus an explicit test with a foreign `Origin`).

## Owner scripts

- **AUTH-010** `pnpm owner:create` asks for email and password (or reads them from flags), creates the single owner, enables TOTP, prints the `otpauth://` URI and the 10 backup codes once, and refuses when an owner already exists.
- **AUTH-011** `pnpm owner:reset` replaces the password and TOTP secret of the existing owner and invalidates all sessions; refuses when no owner exists; both scripts need all four deployment variables (validated by the same check as the app), read from the env file named by `--env-file`, and require the printed database host to be confirmed before they connect.
- **AUTH-012** Both scripts never print the password, and passwords shorter than 12 characters are rejected.

## Owner sign-in locally (Phase 2 exit)

- **AUTH-013** An end-to-end API test signs in with email, password and a generated TOTP code and reads `GET /api/admin/me` successfully; without the TOTP step it gets 401.
