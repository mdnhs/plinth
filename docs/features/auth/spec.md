# Authentication: spec

Feature code `AUTH`. Source: design spec sections 8, 8b, 18. UI (sign-in and TOTP screens) is built in Phase 3 from the Figma admin nodes; Phase 2 delivers the server side, scripts and tests.

**Status: in progress**

**Delivered: AUTH-001..AUTH-013**

- Phase 2 scope delivered: Better Auth server (email, password, TOTP, backup codes), sign-up off, rate limits, `requireOwner`, sessions, origin check, owner scripts, the HTTP sign-in proof (AUTH-001..013, all enforced by `pnpm check:spec-coverage` through the Delivered line).
- Phase 3 (draft, not delivered): the sign-in UI and Account & security cases AUTH-020..AUTH-042 below. They go into the Delivered line when built.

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

## Sign-in UI (Phase 3)

Figma: Sign in `101:4707`, Sign in · 2-step code `101:4764`, States & feedback `101:4462` (validation and toast patterns), Sidebar `89:893` (Sign out). Routes and redirects: ADM-004..ADM-007. Owner questions: OD-52, OD-60..OD-64.

- **AUTH-020** `/admin/sign-in` matches `101:4707` at 1440 and 390 (centred 398-wide card on `muted` page; at 390 the card fills the width minus 16px gutters), Light, Dark and one non-green accent: owner avatar (OD-52), "Welcome back", "Sign in to manage <host of NEXT_PUBLIC_SITE_URL>", Email (mail icon), Password (key icon) with "Forgot password?" (OD-61), the checkbox "Keep me signed in on this device for 30 days" (OD-62), primary full-width "Sign in" with arrow, and the footnote "Only the site owner can sign in. Visitors use the Let's Talk form.".
- **AUTH-021** Submitting calls `POST /api/auth/sign-in/email` `{ email, password, rememberMe }`. For the owner (TOTP always enabled, AUTH-003) the response is the two-factor challenge (`twoFactorRedirect: true`, Better Auth sets its two-factor cookie): the UI navigates to `/admin/sign-in/code?next=...`, keeping `next`.
- **AUTH-022** Client validation before submit (ADM-063 pattern): email required and well-formed, password required. While the request runs the button is disabled and shows the loading state; Enter submits; double submit is impossible.
- **AUTH-023** Wrong email or wrong password (401 from Better Auth) shows one generic error under the password field and the summary banner, never saying which part was wrong (AUTH-006); the password field is cleared and focused; the email is kept (copy OD-60).
- **AUTH-024** 429 `rate_limited` (AUTH-005) on sign-in or code verification shows an error stating when to try again, computed from `retry-after` (rounded up to minutes), and disables the submit button until then (copy OD-60).
- **AUTH-025** `/admin/sign-in/code` matches `101:4764`: key icon tile, "Enter your code", "Open your authenticator app and type the 6-digit code for “<host>”.", six one-digit boxes, "Verify" (disabled until six digits), "Lost your phone? Use a recovery code". Boxes accept digits only, move focus forward on input and back on Backspace, and accept a pasted 6-digit code into all boxes (auto-submit: OD-64). Submitting calls `POST /api/auth/two-factor/verify-totp` `{ code }`; success navigates to `next` or `/admin`.
- **AUTH-026** A wrong code shows an error under the boxes (ADM-063 pattern, boxes red), clears them and focuses the first; an expired or missing challenge (Better Auth 401 on verify) sends the user back to `/admin/sign-in` with a notice (copy OD-60).
- **AUTH-027** "Use a recovery code" swaps the code boxes for one text input (recovery code, 10 characters) and calls `POST /api/auth/two-factor/verify-backup-code` `{ code }`; a link returns to the authenticator code. No Figma node for this state (OD-63). A used or wrong backup code behaves as AUTH-026.
- **AUTH-028** `/admin/sign-in?reason=expired` (ADM-007) shows a notice above the form that the session ended (copy OD-60); after sign-in the user lands on `next`.
- **AUTH-029** Sign out (sidebar footer, `89:893`; mobile entry OD-55) calls `POST /api/auth/sign-out`, then replaces the location with `/admin/sign-in` (no back navigation into the admin from the history: the server redirect of ADM-004 applies). If there is a dirty form, the leave guard (ADM-037) runs first.
- **AUTH-030** Accessibility: labels bound to inputs, `autocomplete="username"`/`current-password`/`one-time-code`, `inputmode="numeric"` on code boxes, the six boxes grouped with one accessible name ("Verification code") and errors linked by `aria-describedby` and announced (`role="alert"`); axe clean in Light and Dark; Tab order follows the visual order.
- **AUTH-031** The sign-in pages carry `noindex` (ADM-003), render without the shell, and make no admin API call before sign-in.

## Account & security (Phase 3)

Figma: Settings `99:3409`, section "Account & security" (`99:3735`): "Only you can sign in to this admin.", Sign-in email row with "Change password", Two-step verification toggle, sessions list. Owner questions: OD-65..OD-67.

- **AUTH-035** The Sign-in email row shows the owner's email and "password changed <relative time>" (from the credential `account.updatedAt`; OD-67). Data comes from `GET /api/admin/account` (new, owner only: `{ email, passwordChangedAt, twoFactorEnabled }`).
- **AUTH-036** Two-step verification row: label "Two-step verification", helper "Ask for a 6-digit code from an authenticator app when signing in.", Switch on. TOTP is mandatory for the owner (AUTH-003), so the switch is shown on and disabled with an explanation until the owner decides otherwise (OD-65). If enabling/disabling is approved, it needs `POST /api/auth/two-factor/disable` / `enable` `{ password }` and an enrolment flow (QR code, backup codes) that has no Figma node.
- **AUTH-037** Sessions list: one row per active session: device icon (laptop or smartphone from the user agent), "<device> · <browser>", "<location?> · active now | <relative last active>" (location: OD-67), the current session tagged "This device" (no button), others with an outline "Sign out" button. Data: `GET /api/admin/sessions` (new wrapper around Better Auth `listSessions`, returning `{ id, device, browser, lastActiveAt, current }` and never the session token).
- **AUTH-038** "Sign out" on a row calls `DELETE /api/admin/sessions/:id` (new wrapper around Better Auth `revokeSession`); the row disappears, a success toast confirms; revoking the current session is refused (400). A revoked device gets 401 on its next request (ADM-007).
- **AUTH-039** "Change password" opens a Dialog (no Figma node, OD-66) with Current password, New password (min 12, AUTH-012) and Confirm; submit calls `POST /api/auth/change-password` `{ currentPassword, newPassword, revokeOtherSessions: true }`; wrong current password shows a field error; success toasts and updates "password changed just now"; other sessions are revoked.
- **AUTH-040** `change-password` is added to the auth rate-limit budget (`LIMITED_PATHS`, like sign-in) so the current password cannot be brute-forced from a stolen session.
- **AUTH-041** All Account & security calls require the owner (401 otherwise, AUTH-007); mutating ones are origin-checked (AUTH-009).
- **AUTH-042** Loading: skeleton rows for the account row and sessions; a failed load shows the card with an error row and Retry (OD-60 copy); Light, Dark and one non-green accent; 390 single column, rows wrap the button under the text when needed.

### Data model and API additions (for the plan writer)

- `GET /api/admin/account` (owner): `{ email, passwordChangedAt, twoFactorEnabled }`.
- `GET /api/admin/sessions`, `DELETE /api/admin/sessions/:id` (owner): wrappers over Better Auth `listSessions` / `revokeSession` that keep tokens server side; user-agent parsing to device/browser.
- Better Auth endpoints used directly by the client: `POST /api/auth/sign-in/email`, `POST /api/auth/two-factor/verify-totp`, `POST /api/auth/two-factor/verify-backup-code`, `POST /api/auth/sign-out`, `POST /api/auth/change-password`; `getSession` on the server for ADM-004..006.
- Rate-limit rule for `/change-password` (AUTH-040). No schema change (Better Auth tables already hold `session.userAgent`, `session.ipAddress`, `account.updatedAt`).
