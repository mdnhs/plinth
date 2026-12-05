/**
 * Test-only entry of the auth feature: owner creation, sign-in and the admin route-table check. Never imported by
 * production code (ESLint allows it only from test files) and not re-exported from index.ts, so it stays out of
 * the server bundle.
 */
export {
  createTestOwner,
  signInTestOwner,
  cookiesFrom,
  totp,
  randomIp,
  type TestOwner,
} from "./testing/owner";
export { newSoftCredential, attest, assertion, type SoftCredential } from "./testing/webauthn";
export { ownerAuthDouble } from "./testing/auth-double";
export { listAdminRoutes, assertAdminRoutesGuarded, type AdminRoute } from "./testing/admin-routes";
