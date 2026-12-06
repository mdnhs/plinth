# Authentication: spec

Feature code `AUTH`. Source: design spec sections 8, 8b, 18. UI (sign-in and TOTP screens) is built in Phase 3 from the Figma admin nodes; Phase 2 delivers the server side, scripts and tests.

**Status: done**

**Delivered: AUTH-001..AUTH-013, AUTH-020..AUTH-031, AUTH-035..AUTH-069**

- Phase 2 & 3 complete: Better Auth server (email, password, TOTP, backup codes), sign-up off, rate limits, `requireOwner`, sessions, origin check, owner scripts, sign-in & 2-step UI, and Account & security card (`AUTH-001..042`).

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

- **AUTH-020** `/admin/sign-in` matches `101:4707` at 1440 and 390 (the 400x468 card centred on the `app-background` page with the footnote 24px below it, card at (520, 196) in the 1440x900 frame; at 390 the card fills the width minus 16px gutters), Light, Dark and one non-green accent: owner avatar and name from the one owner identity (`PRO-042`, OD-52), "Welcome back", "Sign in to manage <host of NEXT_PUBLIC_SITE_URL>", Email (mail icon), Password (key icon) with "Forgot password?" (OD-61), the checkbox "Keep me signed in on this device for 30 days" (OD-62), primary full-width "Sign in" with arrow, and the footnote "Only the site owner can sign in. Visitors use the Let's Talk form.".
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

## Second factors: authenticator app and passkeys (owner decision 2026-12-05)

No Figma node: composed from the design system (Settings rows, Button, Input, Dialog, Toast) and logged as OD-126..OD-129. Owner decisions (binding): a passkey is a **second step after email and password**, never a password-less sign-in (OD-126); the authenticator app may be removed **at any time**, even when that leaves password-only sign-in (OD-127, chosen against the recommendation after a warning). This replaces the "TOTP is mandatory" rule of AUTH-003/AUTH-036 (OD-65 is decided by OD-127).

**The rule.** The account's second factors are a verified authenticator app (TOTP) and any number of passkeys. While the account has **any** second factor, a session counts for the admin only if it passed one (TOTP code, backup code, passkey, or the enrolment of a factor in that session). When the account has **none**, a password-only sign-in creates a session that **grants admin access**. Better Auth's `twoFactorEnabled` is kept equal to "has a verified TOTP or at least one passkey", which is what makes the sign-in challenge fire.

- **AUTH-043** Challenge in all four combinations: TOTP only and TOTP + passkey: a correct password returns the two-factor challenge (no session); passkey only: the challenge fires too and `twoFactorMethods` has no `totp`; TOTP is refused for it (`verify-totp` fails). None: a correct password creates the session directly, and that session passes `requireOwner` and the admin page guard.
- **AUTH-044** `requireOwner` and the admin page guard (ADM-004..006) accept a session only when the account has no second factor, or the session passed one. Each session row records how it passed (`session.second_factor`: `totp`, `backup_code`, `passkey`, `enrolment`, or null for password only); a session created by `change-password` keeps the value of the session that asked. A password-only session while a factor exists gets 401 (fail closed also when `twoFactorEnabled` and the factor rows disagree).
- **AUTH-045** Passkey second step: with a pending challenge, `POST /api/auth/two-factor/passkey/options` returns WebAuthn request options for that user's passkeys only (`userVerification: "required"`, `rpId` = host of `BETTER_AUTH_URL`); `POST /api/auth/two-factor/verify-passkey` `{ response }` creates the session when the assertion verifies against the stored challenge, the expected origin (origin of `BETTER_AUTH_URL` only) and rpID, with user verification, and the credential belongs to the pending user; it bumps the counter and `lastUsedAt`.
- **AUTH-046** Passkey bypass attempts all fail without creating a session: no pending challenge (401, no options and no verify); a credential of another user; a replayed or reused WebAuthn challenge (each is single-use and bound to one pending challenge); an assertion without user verification; a wrong origin or rpID. The pending challenge is consumed only on success. There is no password-less passkey sign-in: Better Auth's passkey plugin is not installed (no `/sign-in/passkey`, no `/passkey/*`), and no other path creates a session from a passkey alone.
- **AUTH-047** The passkey endpoints have the TOTP limits: the `totp` budget per client address on both paths, the per-challenge attempt counter shared with TOTP and backup codes (5), and the account lockout (10 failures, 15 minutes) when a `two_factor` row exists. Errors never say whether an email or account exists (they need a pending challenge, which needs the password).
- **AUTH-048** `trustDevice` is refused on `verify-totp` and `verify-backup-code` (400): a remembered device would skip the second factor.
- **AUTH-049** Only the Better Auth paths the app uses are reachable over HTTP under `/api/auth/*`: `sign-in/email`, `sign-out`, `get-session`, `two-factor/verify-totp`, `two-factor/verify-backup-code`, `two-factor/passkey/options`, `two-factor/verify-passkey`. Every other path (for example `two-factor/enable`, `two-factor/disable`, `two-factor/generate-backup-codes`, `sign-up/email`, `change-password`) answers 404; factor management goes through the owner routes below.

### Owner routes `/api/admin/security/*`

All are owner-only (AUTH-007, AUTH-044) and origin-checked when mutating (AUTH-009). Every mutating call is rate limited per owner (`security` budget, 10 per 15 min) and needs the current password where stated; a wrong password is a field error on `password`. Every factor change (add or remove TOTP, add or remove a passkey) revokes every other session and marks the current one as passed (`enrolment`), because it just proved the factor.

- **AUTH-050** `GET /api/admin/security` returns `{ totp: { enabled }, passkeys: [{ id, name, createdAt, lastUsedAt }], backupCodes: { available }, passwordOnly }` (no secrets, no public keys).
- **AUTH-051** Add authenticator: `POST /totp/start` `{ password }` returns `{ totpURI, manualKey }` and stores the new secret unverified (it does not count yet; an existing passkey-only account keeps its backup codes). `POST /totp/activate` `{ password, code }` activates it only for a correct code (wrong code: field error, nothing changes). When it is the first factor the response carries 10 new backup codes, shown once; otherwise the existing codes stay. 409 when an authenticator is already active.
- **AUTH-052** Remove authenticator: `DELETE /totp` `{ password }`. Allowed at any time (OD-127). With passkeys left, the passkeys stay the second factor and the backup codes stay; with none left, the backup codes are deleted and sign-in becomes password-only. The secret is replaced so the old app's codes never work again.
- **AUTH-053** Add passkey: `POST /passkeys/options` `{ password }` returns WebAuthn creation options (`userVerification: "required"`, `attestation: "none"`, existing credentials excluded, rpID and origin from `BETTER_AUTH_URL`); the challenge is single-use and bound to the session. `POST /passkeys` `{ password, name, response }` verifies and stores it (name 1..60, default "Passkey"); when it is the first factor the response carries 10 new backup codes, shown once.
- **AUTH-054** Rename passkey: `PATCH /passkeys/:id` `{ name }` (no password; not a factor change). Delete passkey: `DELETE /passkeys/:id` `{ password }`; the last factor removed deletes the backup codes. A passkey of another user is 404.
- **AUTH-055** Regenerate backup codes: `POST /backup-codes` `{ password }` returns 10 new codes (shown once, the old ones stop working); 409 when the account has no second factor. Backup codes work as a recovery step only while a factor exists.
- **AUTH-056** `pnpm owner:reset` also deletes every passkey (and keeps its TOTP re-enrolment, AUTH-011).

### Account & security UI (OD-128, OD-129)

- **AUTH-057** The "Two-step verification" row becomes a list of factors: "Authenticator app" (On with Remove, or Off with "Set up"), "Passkeys" (each passkey row: name, "Added <date> · Last used <relative|never>", Rename and Remove; "Add passkey" button, hidden when the browser has no WebAuthn), "Backup codes" ("Regenerate", only with a factor). With no factor a warning note says sign-in needs only the password.
- **AUTH-058** Set up authenticator dialog: step 1 password; step 2 QR code drawn in the browser (no external service) with the manual key (copyable) and a 6-digit code field; step 3 (first factor only) the 10 backup codes with Copy and "I saved them". Add passkey dialog: password and name, then the browser prompt; the first factor shows the backup codes the same way.
- **AUTH-059** Removing the authenticator or a passkey opens a confirm dialog with a password field; when the removal leaves no factor the dialog warns explicitly "Sign-in will need only your password" and the confirm button reads "Remove and use password only". Success toasts and other sessions disappear from the list.
- **AUTH-060** Sign-in code screen: shows the 6-digit boxes only when TOTP is active; offers "Use a passkey" when the account has a passkey (passkey-only: the passkey button is the main action and the boxes are hidden); "Use a recovery code" stays. A failed or cancelled passkey prompt shows the AUTH-026 error style.
- **AUTH-061** Accessibility: every dialog has a title and description, the QR code has a text alternative and the manual key, errors are announced; axe clean in Light and Dark on the settings page with dialogs open and on the code screen.
- **AUTH-062** End to end with Chromium's virtual authenticator: add a passkey in Settings, sign out, sign in with password, choose "Use a passkey", reach the admin; then remove the passkey (password + confirm).

### Hardening (security review of the second factors, 2026-12-06)

- **AUTH-063** An expired account lock (AUTH-047) is cleared together with its failure count before the next passkey verification, as Better Auth's two-factor plugin does for TOTP: the first failure after the 15 minutes counts 1 and does not re-lock the account; the clear is guarded (`locked_until <= now`) so a lock set meanwhile by a concurrent failure stays.
- **AUTH-064** `verify-totp` and `verify-backup-code` need a valid pending two-factor challenge (Better Auth's signed `two_factor` cookie and its unexpired verification row); a session cookie alone answers 401 `INVALID_TWO_FACTOR_COOKIE`. Better Auth's session (enrolment) mode is therefore unreachable: it can neither mint a session, spend a backup code, nor activate an authenticator started through `/totp/start` without the owner routes' password re-entry.
- **AUTH-065** `change-password` copies the asking session's second-factor marker (AUTH-044) only to the rotated session it created (matched by the session token Better Auth returns), never to another password-only session that exists at that moment.
- **AUTH-066** Factor changes of one user (`/totp/start`, `/totp/activate`, `DELETE /totp`, `POST /passkeys`, `DELETE /passkeys/:id`, `POST /backup-codes`) run in one transaction that first locks the user's row (`SELECT ... FOR UPDATE`), so they are serialized: concurrent removal of the last two factors ends password-only with no backup codes and `twoFactorEnabled` off; adding a passkey while the authenticator is removed ends with a second factor and usable backup codes. The password check and rate limit stay outside the lock.
- **AUTH-067** The passkey limit (`MAX_PASSKEYS`, 10) is checked under that lock where the row is inserted, not only when the options are issued (409 `passkey_limit`). A credential id that already exists for any user is 409 `passkey_exists`, also when two registrations race (the unique constraint decides, not a check before the insert).
- **AUTH-068** `passkey.counter` is `bigint` (migration `0009`, additive; `0008` stays frozen): WebAuthn signature counters are unsigned 32-bit, so values above 2^31 are stored at registration and after a verification.
- **AUTH-069** `GET /api/admin/account` returns `twoFactorEnabled` from the account's factor rows (a verified authenticator or at least one passkey), the same rule as `requireOwner` (AUTH-044), not a constant and not Better Auth's flag alone.

### Data model and API additions (for the plan writer)

- `GET /api/admin/account` (owner): `{ email, passwordChangedAt, twoFactorEnabled }` (`twoFactorEnabled` from the factor rows, AUTH-069).
- `GET /api/admin/sessions`, `DELETE /api/admin/sessions/:id` (owner): wrappers over Better Auth `listSessions` / `revokeSession` that keep tokens server side; user-agent parsing to device/browser.
- Better Auth endpoints used directly by the client: `POST /api/auth/sign-in/email`, `POST /api/auth/two-factor/verify-totp`, `POST /api/auth/two-factor/verify-backup-code`, `POST /api/auth/sign-out`, `POST /api/auth/change-password`; `getSession` on the server for ADM-004..006.
- Rate-limit rule for `/change-password` (AUTH-040). No schema change (Better Auth tables already hold `session.userAgent`, `session.ipAddress`, `account.updatedAt`).
